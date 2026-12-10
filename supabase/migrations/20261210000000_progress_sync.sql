-- Optional account: a student's review progress, so that a phone and a laptop stay in
-- step. One row per account, read and written by its owner only. It hangs on the account
-- itself, not on the duels profile: syncing needs no pseudonym. Deleting the account
-- (delete_account) deletes the row.

create table public.progress (
  user_id uuid primary key references auth.users (id) on delete cascade,
  -- The cards of src/lib/progress-store.ts, by card id. The page checks every entry it
  -- reads back; the server only bounds the size.
  cards jsonb not null,
  -- Goes up by one at each write. A device writes only over the version it last read, so
  -- that two devices never erase each other's answers.
  version integer not null default 1,
  updated_at timestamptz not null default now(),
  constraint progress_cards_object check (jsonb_typeof(cards) = 'object'),
  constraint progress_cards_size check (octet_length(cards::text) <= 2000000)
);

alter table public.progress enable row level security;

-- Nothing for visitors who are not signed in. A student chooses the cards, never the
-- version or the date.
revoke all on public.progress from anon, authenticated;
grant select, delete on public.progress to authenticated;
grant insert (user_id, cards) on public.progress to authenticated;
grant update (cards) on public.progress to authenticated;

create policy progress_read_own on public.progress for select to authenticated
  using (user_id = (select auth.uid()));
create policy progress_create_own on public.progress for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy progress_write_own on public.progress for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy progress_delete_own on public.progress for delete to authenticated
  using (user_id = (select auth.uid()));

create function public.progress_stamp() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.version := old.version + 1;
  new.updated_at := now();
  return new;
end;
$$;

create trigger progress_stamp before update on public.progress
  for each row execute function public.progress_stamp();

revoke execute on function public.progress_stamp() from public, anon, authenticated;
