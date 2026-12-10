-- Optional account, follow-up: bounds the saved progress beyond its size in bytes. The
-- page never comes near the limit: the deck holds a few hundred cards.
--
-- How often an account rewrites its row is not bounded here. A limit in the update trigger
-- refused honest writes (two devices syncing at the same moment, an answer sent just
-- before signing out) and was avoided by deleting the row and creating it again.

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
