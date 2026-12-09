-- Friends and duels. Every table has row-level security: a signed-in student reads and
-- writes only what concerns them. No free text is stored: a pseudonym is two numbers, a
-- duel holds ids and right/wrong marks. Deleting the account deletes every row below.

-- Profiles: one per account, a pseudonym made of two list positions (src/lib/social.ts).
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  noun smallint not null check (noun between 0 and 99),
  adjective smallint not null check (adjective between 0 and 99),
  created_at timestamptz not null default now()
);

-- The code a student gives to a friend. Kept apart from the profile so that a friend
-- cannot read it and pass it on.
create table public.friend_codes (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  code text not null unique check (code ~ '^[0-9A-F]{10}$')
);

-- One row per pair of friends, smaller id first.
create table public.friendships (
  user_a uuid not null references public.profiles (id) on delete cascade,
  user_b uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_a, user_b),
  check (user_a < user_b)
);

create table public.duels (
  id uuid primary key default gen_random_uuid(),
  challenger uuid not null references public.profiles (id) on delete cascade,
  opponent uuid not null references public.profiles (id) on delete cascade,
  lesson text not null check (lesson ~ '^[a-z0-9-]{1,100}$'),
  track text not null check (track ~ '^[a-z0-9-]{0,40}$'),
  question_ids text[] not null check (
    cardinality(question_ids) between 1 and 20
    and array_to_string(question_ids, '') ~ '^[A-Za-z0-9_-]+$'
    and length(array_to_string(question_ids, ',')) <= 1500
  ),
  challenger_results boolean[] not null,
  opponent_results boolean[],
  created_at timestamptz not null default now(),
  answered_at timestamptz,
  check (challenger <> opponent),
  check (cardinality(challenger_results) = cardinality(question_ids)),
  check (opponent_results is null or cardinality(opponent_results) = cardinality(question_ids)),
  check ((opponent_results is null) = (answered_at is null))
);

create index duels_challenger on public.duels (challenger);
create index duels_opponent on public.duels (opponent);
create index friendships_user_b on public.friendships (user_b);

alter table public.profiles enable row level security;
alter table public.friend_codes enable row level security;
alter table public.friendships enable row level security;
alter table public.duels enable row level security;

-- Nothing for visitors who are not signed in; the least needed for those who are.
revoke all on public.profiles, public.friend_codes, public.friendships, public.duels from anon, authenticated;
grant select, insert on public.profiles to authenticated;
grant update (noun, adjective) on public.profiles to authenticated;
grant select on public.friend_codes to authenticated;
grant select, delete on public.friendships to authenticated;
grant select, insert on public.duels to authenticated;

create function public.are_friends(one uuid, other uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.friendships
    where user_a = least(one, other) and user_b = greatest(one, other)
  );
$$;

create policy "own profile and friends' profiles" on public.profiles for select to authenticated
  using (id = (select auth.uid()) or public.are_friends(id, (select auth.uid())));
create policy "create own profile" on public.profiles for insert to authenticated
  with check (id = (select auth.uid()));
create policy "change own pseudonym" on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

create policy "own code" on public.friend_codes for select to authenticated
  using (user_id = (select auth.uid()));

create policy "own friendships" on public.friendships for select to authenticated
  using ((select auth.uid()) in (user_a, user_b));
create policy "leave a friendship" on public.friendships for delete to authenticated
  using ((select auth.uid()) in (user_a, user_b));

create policy "own duels" on public.duels for select to authenticated
  using ((select auth.uid()) in (challenger, opponent));
create policy "challenge a friend" on public.duels for insert to authenticated
  with check (
    challenger = (select auth.uid())
    and opponent_results is null
    and public.are_friends(challenger, opponent)
  );

-- Ten hexadecimal characters taken from a random UUID: about a million million codes.
create function public.new_friend_code() returns text
language sql volatile set search_path = '' as $$
  select upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 10));
$$;

create function public.give_friend_code() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  -- A clash between two codes is very unlikely; try again a few times if it happens.
  for attempt in 1..5 loop
    begin
      insert into public.friend_codes (user_id, code) values (new.id, public.new_friend_code());
      return new;
    exception when unique_violation then
      null;
    end;
  end loop;
  raise exception 'no free friend code';
end;
$$;

create trigger profile_gets_code after insert on public.profiles
  for each row execute function public.give_friend_code();

-- Typing a friend's code makes the two students friends: giving one's code is the consent.
create function public.add_friend(friend_code text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  friend uuid;
begin
  if me is null or not exists (select 1 from public.profiles where id = me) then
    raise exception 'profile_missing';
  end if;
  select user_id into friend from public.friend_codes where code = friend_code;
  if friend is null then
    raise exception 'code_unknown';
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

-- The opponent answers once; nothing else in a duel can be changed afterwards.
create function public.answer_duel(duel uuid, results boolean[]) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.duels
    set opponent_results = results, answered_at = now()
    where id = duel and opponent = auth.uid() and opponent_results is null;
  if not found then
    raise exception 'duel_not_open';
  end if;
end;
$$;

-- Right to erasure: removes the account, and with it the profile, code, friendships and duels.
create function public.delete_account() returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then
    raise exception 'not_signed_in';
  end if;
  delete from auth.users where id = auth.uid();
end;
$$;

revoke execute on function
  public.are_friends(uuid, uuid),
  public.new_friend_code(),
  public.give_friend_code(),
  public.add_friend(text),
  public.answer_duel(uuid, boolean[]),
  public.delete_account()
from public, anon;
grant execute on function
  public.are_friends(uuid, uuid),
  public.add_friend(text),
  public.answer_duel(uuid, boolean[]),
  public.delete_account()
to authenticated;
