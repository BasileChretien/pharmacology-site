-- Unused accounts: an account with no activity for two years is deleted, once a day, with
-- all that hangs on it (profile, code, friendships, duels, saved progress, sessions). The
-- privacy page announces this delay (src/lib/privacy.ts): change both together.
--
-- Activity is the latest of: account created, sign-in, session refreshed (a signed-in device
-- opens the duels page, or the review page when it syncs), sign-out, progress saved, duel
-- sent, duel answered. An action of a friend does not count.

-- Signing out deletes the session, and with it the only trace of the visits it served. The
-- site calls note_activity just before (src/lib/supabase-auth.ts), so that an account used
-- yesterday is not taken for one unused since its last sign-in.
create table public.account_activity (
  user_id uuid primary key references auth.users (id) on delete cascade,
  last_seen timestamptz not null default now()
);
alter table public.account_activity enable row level security;
-- Written by note_activity only, read by the daily job only.
revoke all on public.account_activity from anon, authenticated;

create function public.note_activity() returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then
    raise exception 'not_signed_in';
  end if;
  insert into public.account_activity (user_id) values (auth.uid())
    on conflict (user_id) do update set last_seen = now();
end;
$$;
revoke execute on function public.note_activity() from public, anon;
grant execute on function public.note_activity() to authenticated;

create function public.delete_unused_accounts() returns integer
language plpgsql set search_path = '' as $$
declare
  removed integer;
begin
  delete from auth.users u
  where greatest(
    u.created_at,
    u.last_sign_in_at,
    -- refreshed_at is stored without a time zone, in UTC.
    (select max(greatest(s.updated_at, s.refreshed_at at time zone 'utc'))
      from auth.sessions s where s.user_id = u.id),
    (select a.last_seen from public.account_activity a where a.user_id = u.id),
    (select p.updated_at from public.progress p where p.user_id = u.id),
    (select max(d.created_at) from public.duels d where d.challenger = u.id),
    (select max(d.answered_at) from public.duels d where d.opponent = u.id)
  ) < now() - interval '2 years';
  get diagnostics removed = row_count;
  return removed;
end;
$$;

-- For the daily job only: no visitor and no student may start it.
revoke execute on function public.delete_unused_accounts() from public, anon, authenticated;

-- Every day at 03:17 UTC. Where the extension does not exist (the embedded database of the
-- tests), the function is created and nothing calls it: the warning says so.
do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron with schema pg_catalog;
    grant usage on schema cron to postgres;
    grant all privileges on all tables in schema cron to postgres;
    perform cron.schedule(
      'delete-unused-accounts', '17 3 * * *', 'select public.delete_unused_accounts()'
    );
  else
    raise warning 'pg_cron is not available: unused accounts are NOT deleted automatically';
  end if;
end;
$$;
