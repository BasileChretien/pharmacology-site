// The deletion of accounts unused for two years, run against an embedded Postgres (PGlite).
// The daily schedule itself (pg_cron) does not exist there: only its text is checked.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';

const ALICE = '11111111-1111-4111-8111-111111111111';
const BOB = '22222222-2222-4222-8222-222222222222';

// The columns are those of Supabase's own auth schema, with their types.
const SUPABASE_STAND_IN = `
  create role anon nologin;
  create role authenticated nologin;
  create schema auth;
  create table auth.users (
    id uuid primary key, created_at timestamptz, last_sign_in_at timestamptz
  );
  create table auth.sessions (
    user_id uuid not null references auth.users (id) on delete cascade,
    updated_at timestamptz, refreshed_at timestamp
  );
  create function auth.uid() returns uuid language sql stable as $$
    select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
  $$;
  grant usage on schema auth to anon, authenticated;
  grant usage on schema public to anon, authenticated;
`;

const FILE = '20261225000000_unused_accounts.sql';
const migrations = join(process.cwd(), 'supabase', 'migrations');
let db: PGlite;

beforeAll(async () => {
  db = new PGlite();
  await db.exec(SUPABASE_STAND_IN);
  for (const file of readdirSync(migrations).sort()) {
    await db.exec(readFileSync(join(migrations, file), 'utf8'));
  }
}, 60_000);

/** Alice and Bob: accounts opened three years ago, never used since. */
beforeEach(async () => {
  await db.exec('delete from auth.users');
  for (const user of [ALICE, BOB]) {
    await db.query(
      "insert into auth.users values ($1, now() - interval '3 years', now() - interval '3 years')",
      [user],
    );
    await db.query('insert into profiles (id, noun, adjective) values ($1, 1, 2)', [user]);
  }
});

const run = async (): Promise<string[]> => {
  await db.query('select delete_unused_accounts()');
  return (await db.query<{ id: string }>('select id from auth.users order by id')).rows.map((r) => r.id);
};

const DUEL = `insert into duels
  (challenger, opponent, lesson, track, question_ids, challenger_results, opponent_results, created_at, answered_at)
  values ($1, $2, 'l', '', '{q}', '{true}', $3, now() - $4::interval, now() - $5::interval)`;

describe('accounts unused for two years', () => {
  it('are deleted with their profile, code, duels and progress', async () => {
    await db.query(DUEL, [ALICE, BOB, null, '3 years', null]);
    await db.query(
      "insert into progress (user_id, cards, updated_at) values ($1, '{}', now() - interval '3 years')",
      [ALICE],
    );
    expect(await run()).toEqual([]);
    for (const table of ['profiles', 'friend_codes', 'duels', 'progress']) {
      expect((await db.query(`select 1 from ${table}`)).rows, table).toEqual([]);
    }
  });

  it('go one day after the limit, not one day before', async () => {
    const signIn = 'update auth.users set last_sign_in_at = now() - $2::interval where id = $1';
    await db.query(signIn, [ALICE, '2 years -1 day']);
    await db.query(signIn, [BOB, '2 years 1 day']);
    expect(await run()).toEqual([ALICE]);
  });

  it('are kept when a device that stayed signed in opened the site', async () => {
    await db.query("insert into auth.sessions values ($1, null, now() at time zone 'utc')", [ALICE]);
    await db.query('insert into auth.sessions values ($1, now(), null)', [BOB]);
    expect(await run()).toEqual([ALICE, BOB]);
  });

  it('are kept when the student used the site, then signed out', async () => {
    await db.query("insert into auth.sessions values ($1, now(), now() at time zone 'utc')", [ALICE]);
    await db.exec(`set request.jwt.claim.sub = '${ALICE}'; set role authenticated;`);
    try {
      await db.query('select note_activity()');
      await db.query('select note_activity()');
      await expect(db.query('select * from account_activity')).rejects.toThrow(/permission denied/);
    } finally {
      await db.exec('reset role; reset request.jwt.claim.sub;');
    }
    // What signing out does on the server.
    await db.query('delete from auth.sessions where user_id = $1', [ALICE]);
    expect(await run()).toEqual([ALICE]);
  });

  it('are kept when progress was saved', async () => {
    await db.query("insert into progress (user_id, cards) values ($1, '{}')", [ALICE]);
    expect(await run()).toEqual([ALICE]);
  });

  it('are kept by a duel sent or answered, not by a duel received', async () => {
    await db.query(DUEL, [ALICE, BOB, null, '1 day', null]);
    expect(await run()).toEqual([ALICE]);
  });

  it('are kept when the student answered an old duel', async () => {
    await db.query(DUEL, [ALICE, BOB, '{true}', '3 years', '1 day']);
    expect(await run()).toEqual([BOB]);
  });

  it('cannot be deleted by a visitor or a student', async () => {
    for (const role of ['anon', 'authenticated']) {
      await db.exec(`set role ${role}`);
      try {
        await expect(db.query('select delete_unused_accounts()')).rejects.toThrow(/permission denied/);
      } finally {
        await db.exec('reset role');
      }
    }
  });

  it('are looked for every day', () => {
    const sql = readFileSync(join(migrations, FILE), 'utf8');
    expect(sql).toMatch(/cron\.schedule\(\s*'delete-unused-accounts', '17 3 \* \* \*'/);
  });
});
