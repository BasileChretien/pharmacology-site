-- Optional account, follow-up: bounds the saved progress beyond its size in bytes, and the
-- rate at which one account rewrites it. The page never comes near either limit: the deck
-- holds a few hundred cards and the page writes a few seconds after an answer.

-- At most this many cards, each under an id of bounded length.
create function public.progress_bounds() returns trigger
language plpgsql set search_path = '' as $$
begin
  if jsonb_typeof(new.cards) = 'object' and (
    (select count(*) from jsonb_object_keys(new.cards)) > 20000
    or exists (select 1 from jsonb_object_keys(new.cards) as id where length(id) > 200)
  ) then
    raise exception 'progress_too_large' using errcode = '23514';
  end if;
  return new;
end;
$$;

create trigger progress_bounds before insert or update on public.progress
  for each row execute function public.progress_bounds();

revoke execute on function public.progress_bounds() from public, anon, authenticated;

-- One rewrite a second for an account: a loop of writes is refused, and the page tries
-- again a few seconds later.
create or replace function public.progress_stamp() returns trigger
language plpgsql set search_path = '' as $$
begin
  if old.updated_at > now() - interval '1 second' then
    raise exception 'progress_too_fast';
  end if;
  new.version := old.version + 1;
  new.updated_at := now();
  return new;
end;
$$;
