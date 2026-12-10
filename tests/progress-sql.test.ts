// The access rules of the progress table (optional account), run against an embedded
// Postgres (PGlite) with Supabase's own parts stood in for, as in social-sql.test.ts.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';

const ALICE = '11111111-1111-4111-8111-111111111111';
const BOB = '22222222-2222-4222-8222-222222222222';

const SUPABASE_STAND_IN = `
  create role anon nologin;
  create role authenticated nologin;
  create schema auth;
  create table auth.users (id uuid primary key);
  create function auth.uid() returns uuid language sql stable as $$
    select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
  $$;
  grant usage on schema auth to anon, authenticated;
  grant usage on schema public to anon, authenticated;
`;

const migrations = join(process.cwd(), 'supabase', 'migrations');
let db: PGlite;

async function as<T>(user: string | null, work: () => Promise<T>): Promise<T> {
  await db.exec(`set request.jwt.claim.sub = '${user ?? ''}'; set role ${user ? 'authenticated' : 'anon'};`);
  try {
    return await work();
  } finally {
    await db.exec(`reset role; reset request.jwt.claim.sub;`);
  }
}

const rows = async <T>(sql: string, params: unknown[] = []): Promise<T[]> =>
  (await db.query<T>(sql, params)).rows;

const CARDS = JSON.stringify({ 'lecon/carte': { reps: 1 } });
const save = (user: string, owner = user): Promise<unknown[]> =>
  as(user, () => rows('insert into progress (user_id, cards) values ($1, $2)', [owner, CARDS]));

/** Makes the last write old enough for the next one: the server takes one a second. */
const wait = (): Promise<void> =>
  db.exec(`set session_replication_role = replica; update progress set updated_at = now() - interval '1 minute'; set session_replication_role = default;`).then(() => {});

beforeAll(async () => {
  db = new PGlite();
  await db.exec(SUPABASE_STAND_IN);
  for (const file of readdirSync(migrations).sort()) {
    await db.exec(readFileSync(join(migrations, file), 'utf8'));
  }
}, 60_000);

beforeEach(async () => {
  await db.exec('delete from auth.users');
  for (const user of [ALICE, BOB]) await db.query('insert into auth.users (id) values ($1)', [user]);
});

describe('the progress of an account', () => {
  it('is saved without a duels profile and read back by its owner only', async () => {
    await save(ALICE);
    await save(BOB);
    const mine = await as(ALICE, () => rows<{ user_id: string; version: number }>('select user_id, version from progress'));
    expect(mine).toEqual([{ user_id: ALICE, version: 1 }]);
  });

  it('cannot be created for someone else', async () => {
    await expect(save(ALICE, BOB)).rejects.toThrow(/row-level security/);
  });

  it('shows nothing to a visitor who is not signed in, and takes nothing from them', async () => {
    await save(ALICE);
    await expect(as(null, () => rows('select * from progress'))).rejects.toThrow(/permission denied/);
    await expect(
      as(null, () => rows('insert into progress (user_id, cards) values ($1, $2)', [BOB, CARDS])),
    ).rejects.toThrow(/permission denied/);
  });

  it('cannot be changed or deleted by another student', async () => {
    await save(ALICE);
    await as(BOB, () => rows(`update progress set cards = '{}'`));
    await as(BOB, () => rows('delete from progress'));
    const [row] = await rows<{ cards: unknown; version: number }>('select cards, version from progress');
    expect(row).toEqual({ cards: { 'lecon/carte': { reps: 1 } }, version: 1 });
  });

  it('gets a new version and date from the server at each write', async () => {
    await save(ALICE);
    await wait();
    const written = await as(ALICE, () =>
      rows<{ version: number }>(`update progress set cards = '{}' where version = 1 returning version`),
    );
    expect(written).toEqual([{ version: 2 }]);
    const [row] = await rows<{ recent: boolean }>(`select updated_at > now() - interval '1 minute' as recent from progress`);
    expect(row?.recent).toBe(true);
  });

  it('refuses a write over a version the device has not read', async () => {
    await save(ALICE);
    await wait();
    await as(ALICE, () => rows(`update progress set cards = '{"a/b": {}}' where version = 1`));
    const late = await as(ALICE, () =>
      rows(`update progress set cards = '{}' where version = 1 returning version`),
    );
    expect(late).toEqual([]);
    const [row] = await rows<{ cards: unknown }>('select cards from progress');
    expect(row?.cards).toEqual({ 'a/b': {} });
  });

  it('does not let a student choose the version or the date', async () => {
    await expect(
      as(ALICE, () => rows('insert into progress (user_id, cards, version) values ($1, $2, 99)', [ALICE, CARDS])),
    ).rejects.toThrow(/permission denied/);
    await save(ALICE);
    await expect(as(ALICE, () => rows('update progress set version = 99'))).rejects.toThrow(/permission denied/);
    await expect(
      as(ALICE, () => rows(`update progress set updated_at = '2999-01-01'`)),
    ).rejects.toThrow(/permission denied/);
  });

  it('holds an object of bounded size, nothing else', async () => {
    const insert = (cards: string): Promise<unknown[]> =>
      as(ALICE, () => rows('insert into progress (user_id, cards) values ($1, $2)', [ALICE, cards]));
    await expect(insert('[1, 2]')).rejects.toThrow(/progress_cards_object/);
    await expect(insert(JSON.stringify({ a: 'x'.repeat(2_000_001) }))).rejects.toThrow(/progress_cards_size/);
  });

  it('holds a bounded number of cards under ids of bounded length', async () => {
    const insert = (cards: string): Promise<unknown[]> =>
      as(ALICE, () => rows('insert into progress (user_id, cards) values ($1, $2)', [ALICE, cards]));
    const many = (count: number): string =>
      JSON.stringify(Object.fromEntries(Array.from({ length: count }, (_, i) => [`c${i}`, 1])));
    await expect(insert(many(20001))).rejects.toThrow(/progress_too_large/);
    await expect(insert(JSON.stringify({ ['x'.repeat(201)]: 1 }))).rejects.toThrow(/progress_too_large/);
    await insert(many(20000));
    await wait();
    await expect(
      as(ALICE, () => rows('update progress set cards = $1', [many(20001)])),
    ).rejects.toThrow(/progress_too_large/);
  });

  it('takes one rewrite a second from an account, and the next after that', async () => {
    await save(ALICE);
    await expect(as(ALICE, () => rows(`update progress set cards = '{}'`))).rejects.toThrow(/progress_too_fast/);
    await wait();
    const written = await as(ALICE, () => rows<{ version: number }>(`update progress set cards = '{}' returning version`));
    expect(written).toEqual([{ version: 2 }]);
  });

  it('can be erased by its owner, and goes with the account', async () => {
    await save(ALICE);
    await save(BOB);
    await as(ALICE, () => rows('delete from progress'));
    expect(await rows('select 1 from progress')).toHaveLength(1);
    await as(BOB, () => rows('select delete_account()'));
    expect(await rows('select 1 from progress')).toHaveLength(0);
    expect(await rows('select 1 from auth.users where id = $1', [BOB])).toHaveLength(0);
  });
});
