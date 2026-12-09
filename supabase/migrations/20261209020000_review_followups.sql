-- Three points recorded by the reviews of the duels: arrays with an empty place or a second
-- dimension, dates written before the server set them, and no limit on guessing friend codes.

-- clean-up: begin
-- Rows written while a player could still choose the date of a duel.
update public.duels set answered_at = now() where answered_at > now();
update public.duels set created_at = now() where created_at > now();
-- clean-up: end

-- One mark and one id per question, in a single row: nothing the page cannot read.
-- "not valid": the rule holds for every duel written or changed from now on, and the
-- migration does not fail on a duel written before it (the page already ignores those).
alter table public.duels
  add constraint duels_arrays_are_plain check (
    array_ndims(question_ids) = 1
    and array_ndims(challenger_results) = 1
    and array_position(question_ids, null) is null
    and array_position(challenger_results, null) is null
    and (
      opponent_results is null
      or (array_ndims(opponent_results) = 1 and array_position(opponent_results, null) is null)
    )
  ) not valid;

-- Wrong friend codes typed by a student during the current hour. Only add_friend reads and
-- writes it: no role is granted anything.
create table public.friend_code_misses (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  first_at timestamptz not null default now(),
  misses integer not null default 1
);
alter table public.friend_code_misses enable row level security;
revoke all on public.friend_code_misses from anon, authenticated;

-- Knowing a code is the consent to be friends, so codes must not be guessable by trial:
-- after twenty wrong codes a student waits until the hour is over. An unknown code is now
-- answered with null instead of an error, because an error would undo the count.
create or replace function public.add_friend(friend_code text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  friend uuid;
  max_misses constant integer := 20;
begin
  if me is null or not exists (select 1 from public.profiles where id = me) then
    raise exception 'profile_missing';
  end if;
  if exists (
    select 1 from public.friend_code_misses
    where user_id = me and first_at > now() - interval '1 hour' and misses >= max_misses
  ) then
    raise exception 'too_many_attempts';
  end if;
  select user_id into friend from public.friend_codes where code = friend_code;
  if friend is null then
    insert into public.friend_code_misses as m (user_id) values (me)
      on conflict (user_id) do update set
        misses = case when m.first_at > now() - interval '1 hour' then m.misses + 1 else 1 end,
        first_at = case when m.first_at > now() - interval '1 hour' then m.first_at else now() end;
    return null;
  end if;
  if friend = me then
    raise exception 'code_own';
  end if;
  insert into public.friendships (user_a, user_b)
    values (least(me, friend), greatest(me, friend))
    on conflict do nothing;
  return friend;
end;
$$;

revoke execute on function public.add_friend(text) from public, anon;
grant execute on function public.add_friend(text) to authenticated;
