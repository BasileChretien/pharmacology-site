// The access rules of the friends and duels database, run against an embedded Postgres
// (PGlite). Supabase's own parts are stood in for: the auth schema, its users table,
// auth.uid() and the two roles.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';

const ALICE = '11111111-1111-4111-8111-111111111111';
const BOB = '22222222-2222-4222-8222-222222222222';
const CAROL = '33333333-3333-4333-8333-333333333333';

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

/** The statements of a migration between its "clean-up" markers, to run them again on rows a test made. */
function extractCleanUp(sql: string): string {
  const [, body] = sql.split('-- clean-up: begin');
  if (!body) throw new Error('This migration has no clean-up block.');
  return body.split('-- clean-up: end')[0]!;
}
let db: PGlite;

/** Runs statements as a signed-in student, then goes back to the administrator. */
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

async function codeOf(user: string): Promise<string> {
  const [row] = await as(user, () => rows<{ code: string }>('select code from friend_codes'));
  return row!.code;
}

async function befriend(one: string, other: string): Promise<void> {
  const code = await codeOf(other);
  await as(one, () => rows('select add_friend($1)', [code]));
}

const DUEL = `insert into duels (challenger, opponent, lesson, track, question_ids, challenger_results)
  values ($1, $2, 'pharmacodynamie', 'medecine', '{q-a,q-b}', '{true,false}') returning id`;

beforeAll(async () => {
  db = new PGlite();
  await db.exec(SUPABASE_STAND_IN);
  for (const file of readdirSync(migrations).sort()) {
    await db.exec(readFileSync(join(migrations, file), 'utf8'));
  }
  // Starting the embedded database can take longer than the default ten seconds.
}, 60_000);

beforeEach(async () => {
  await db.exec('delete from auth.users');
  for (const user of [ALICE, BOB, CAROL]) {
    await db.query('insert into auth.users (id) values ($1)', [user]);
    await as(user, () => rows('insert into profiles (id, noun, adjective) values ($1, 1, 2)', [user]));
  }
});

describe('profiles', () => {
  it('gives every new profile a ten-character code that only its owner reads', async () => {
    expect(await codeOf(ALICE)).toMatch(/^[0-9A-F]{10}$/);
    expect(await as(ALICE, () => rows('select * from friend_codes'))).toHaveLength(1);
  });

  it('shows a student their own profile only, until they have friends', async () => {
    expect(await as(ALICE, () => rows<{ id: string }>('select id from profiles'))).toEqual([{ id: ALICE }]);
    await befriend(ALICE, BOB);
    const seen = await as(ALICE, () => rows<{ id: string }>('select id from profiles order by id'));
    expect(seen.map((row) => row.id)).toEqual([ALICE, BOB]);
  });

  it('refuses a profile made for someone else', async () => {
    await db.exec(`insert into auth.users (id) values ('44444444-4444-4444-8444-444444444444')`);
    await expect(
      as(ALICE, () =>
        rows(`insert into profiles (id, noun, adjective) values ('44444444-4444-4444-8444-444444444444', 1, 1)`),
      ),
    ).rejects.toThrow(/row-level security/);
  });

  it('lets a student change their own pseudonym, within the lists, and nobody else’s', async () => {
    await as(ALICE, () => rows('update profiles set noun = 5 where id = $1', [ALICE]));
    await as(ALICE, () => rows('update profiles set noun = 9 where id = $1', [BOB]));
    const nouns = await rows<{ id: string; noun: number }>('select id, noun from profiles order by id');
    expect(nouns.slice(0, 2)).toEqual([
      { id: ALICE, noun: 5 },
      { id: BOB, noun: 1 },
    ]);
    await expect(as(ALICE, () => rows('update profiles set noun = 500'))).rejects.toThrow(/check/);
  });

  it('shows nothing to a visitor who is not signed in', async () => {
    for (const table of ['profiles', 'friend_codes', 'friendships', 'duels']) {
      await expect(as(null, () => rows(`select * from ${table}`))).rejects.toThrow(/permission denied/);
    }
    await expect(as(null, () => rows(`select add_friend('0000000000')`))).rejects.toThrow(/permission denied/);
  });
});

describe('friends', () => {
  it('makes two students friends when one types the other’s code, once', async () => {
    await befriend(ALICE, BOB);
    await befriend(BOB, ALICE);
    expect(await rows('select * from friendships')).toHaveLength(1);
    expect(await as(BOB, () => rows('select * from friendships'))).toHaveLength(1);
    expect(await as(CAROL, () => rows('select * from friendships'))).toHaveLength(0);
  });

  it('refuses an unknown code and one’s own code', async () => {
    expect(await as(ALICE, () => rows(`select add_friend('0000000000')`))).toEqual([{ add_friend: null }]);
    expect(await rows('select * from friendships')).toHaveLength(0);
    const own = await codeOf(ALICE);
    await expect(as(ALICE, () => rows('select add_friend($1)', [own]))).rejects.toThrow(/code_own/);
  });

  it('cannot be created without the code', async () => {
    await expect(
      as(ALICE, () => rows('insert into friendships (user_a, user_b) values ($1, $2)', [ALICE, BOB])),
    ).rejects.toThrow(/permission denied/);
  });

  it('lets either friend leave, and not a third student', async () => {
    await befriend(ALICE, BOB);
    await as(CAROL, () => rows('delete from friendships'));
    expect(await rows('select * from friendships')).toHaveLength(1);
    await as(BOB, () => rows('delete from friendships'));
    expect(await rows('select * from friendships')).toHaveLength(0);
  });
});

describe('duels', () => {
  it('lets a student challenge a friend, and nobody else', async () => {
    await befriend(ALICE, BOB);
    expect(await as(ALICE, () => rows(DUEL, [ALICE, BOB]))).toHaveLength(1);
    await expect(as(ALICE, () => rows(DUEL, [ALICE, CAROL]))).rejects.toThrow(/row-level security/);
  });

  it('refuses a duel sent in someone else’s name or already answered', async () => {
    await befriend(ALICE, BOB);
    await expect(as(ALICE, () => rows(DUEL, [BOB, ALICE]))).rejects.toThrow(/row-level security/);
    await expect(
      as(ALICE, () =>
        rows(
          `insert into duels (challenger, opponent, lesson, track, question_ids, challenger_results, opponent_results, answered_at)
           values ($1, $2, 'pharmacodynamie', '', '{q-a}', '{true}', '{false}', now())`,
          [ALICE, BOB],
        ),
      ),
    ).rejects.toThrow(/permission denied/);
  });

  it('is seen by its two players only', async () => {
    await befriend(ALICE, BOB);
    await as(ALICE, () => rows(DUEL, [ALICE, BOB]));
    expect(await as(BOB, () => rows('select * from duels'))).toHaveLength(1);
    expect(await as(CAROL, () => rows('select * from duels'))).toHaveLength(0);
  });

  it('is answered once, by the opponent, with one mark per question', async () => {
    await befriend(ALICE, BOB);
    const [{ id }] = (await as(ALICE, () => rows<{ id: string }>(DUEL, [ALICE, BOB]))) as [{ id: string }];
    const answer = (user: string, results: string): Promise<unknown[]> =>
      as(user, () => rows('select answer_duel($1, $2::boolean[])', [id, results]));

    await expect(answer(ALICE, '{true,true}')).rejects.toThrow(/duel_not_open/);
    await expect(answer(CAROL, '{true,true}')).rejects.toThrow(/duel_not_open/);
    await expect(answer(BOB, '{true}')).rejects.toThrow(/check/);
    await answer(BOB, '{true,true}');
    await expect(answer(BOB, '{false,false}')).rejects.toThrow(/duel_not_open/);

    const [duel] = await rows<{ opponent_results: boolean[]; answered_at: Date | null }>('select * from duels');
    expect(duel!.opponent_results).toEqual([true, true]);
    expect(duel!.answered_at).not.toBeNull();
  });

  it('cannot be edited or deleted directly', async () => {
    await befriend(ALICE, BOB);
    await as(ALICE, () => rows(DUEL, [ALICE, BOB]));
    await expect(as(ALICE, () => rows(`update duels set challenger_results = '{true,true}'`))).rejects.toThrow(
      /permission denied/,
    );
    await expect(as(BOB, () => rows('delete from duels'))).rejects.toThrow(/permission denied/);
  });

  it('gets its date and its id from the server, never from the player', async () => {
    await befriend(ALICE, BOB);
    const withExtra = (column: string, value: string): Promise<unknown[]> =>
      as(ALICE, () =>
        rows(
          `insert into duels (challenger, opponent, lesson, track, question_ids, challenger_results, ${column})
           values ($1, $2, 'pharmacodynamie', '', '{q-a}', '{true}', ${value})`,
          [ALICE, BOB],
        ),
      );
    await expect(withExtra('created_at', `'infinity'`)).rejects.toThrow(/permission denied/);
    await expect(withExtra('created_at', `'2999-01-01'`)).rejects.toThrow(/permission denied/);
    await expect(withExtra('id', `'55555555-5555-4555-8555-555555555555'`)).rejects.toThrow(/permission denied/);
    await expect(
      as(ALICE, () => rows(`insert into profiles (id, noun, adjective, created_at) values ($1, 1, 1, 'infinity')`, [ALICE])),
    ).rejects.toThrow(/permission denied/);
  });

  it('holds ids and marks only: free text is refused', async () => {
    await befriend(ALICE, BOB);
    const withIds = (ids: string): Promise<unknown[]> =>
      as(ALICE, () =>
        rows(
          `insert into duels (challenger, opponent, lesson, track, question_ids, challenger_results)
           values ($1, $2, 'pharmacodynamie', '', $3::text[], '{true}')`,
          [ALICE, BOB, ids],
        ),
      );
    await expect(withIds('{"un message libre"}')).rejects.toThrow(/check/);
    await expect(
      as(ALICE, () =>
        rows(
          `insert into duels (challenger, opponent, lesson, track, question_ids, challenger_results)
           values ($1, $2, 'Une Leçon', '', '{q-a}', '{true}')`,
          [ALICE, BOB],
        ),
      ),
    ).rejects.toThrow(/check/);
  });
});

describe('arrays of a duel', () => {
  const insert = (ids: string, results: string): Promise<unknown[]> =>
    as(ALICE, () =>
      rows(
        `insert into duels (challenger, opponent, lesson, track, question_ids, challenger_results)
         values ($1, $2, 'pharmacodynamie', '', ${ids}, ${results})`,
        [ALICE, BOB],
      ),
    );

  it('refuse an empty place and a second dimension, which the page could not read', async () => {
    await befriend(ALICE, BOB);
    await expect(insert(`'{q-a,q-b}'`, `'{true,NULL}'`)).rejects.toThrow(/check/);
    await expect(insert(`'{q-a,NULL}'`, `'{true,false}'`)).rejects.toThrow(/check/);
    await expect(insert(`'{{q-a,q-b},{q-c,q-d}}'`, `'{true,false,true,false}'`)).rejects.toThrow();
    await expect(insert(`'{q-a,q-b,q-c,q-d}'`, `'{{true,false},{true,false}}'`)).rejects.toThrow();
  });

  it('refuse the same in an answer', async () => {
    await befriend(ALICE, BOB);
    const [{ id }] = (await as(ALICE, () => rows<{ id: string }>(DUEL, [ALICE, BOB]))) as [{ id: string }];
    await expect(
      as(BOB, () => rows('select answer_duel($1, $2::boolean[])', [id, '{true,NULL}'])),
    ).rejects.toThrow(/check/);
    expect(await rows('select 1 from duels where opponent_results is not null')).toHaveLength(0);
  });
});

describe('guessing friend codes', () => {
  const UNKNOWN = [{ add_friend: null }];
  const guess = (user: string, code: string): Promise<{ add_friend: string | null }[]> =>
    as(user, () => rows<{ add_friend: string | null }>('select add_friend($1)', [code]));

  it('is stopped after twenty wrong codes in an hour, for that student only', async () => {
    for (let attempt = 0; attempt < 20; attempt++) {
      expect(await guess(ALICE, '0000000000')).toEqual(UNKNOWN);
    }
    await expect(guess(ALICE, '0000000000')).rejects.toThrow(/too_many_attempts/);
    await expect(guess(ALICE, await codeOf(BOB))).rejects.toThrow(/too_many_attempts/);
    expect(await guess(CAROL, '0000000000')).toEqual(UNKNOWN);
  });

  it('does not count a right code, and forgets wrong codes after an hour', async () => {
    for (let attempt = 0; attempt < 19; attempt++) {
      expect(await guess(ALICE, '0000000000')).toEqual(UNKNOWN);
    }
    await guess(ALICE, await codeOf(BOB));
    await guess(ALICE, await codeOf(BOB));
    expect(await guess(ALICE, '0000000000')).toEqual(UNKNOWN);
    await expect(guess(ALICE, '0000000000')).rejects.toThrow(/too_many_attempts/);
    await db.exec(`update friend_code_misses set first_at = now() - interval '2 hours'`);
    expect(await guess(ALICE, '0000000000')).toEqual(UNKNOWN);
  });

  it('keeps its count out of every student’s reach', async () => {
    await expect(as(ALICE, () => rows('select * from friend_code_misses'))).rejects.toThrow(/permission denied/);
  });
});

describe('dates written before the server set them', () => {
  it('are brought back to the present by the migration', async () => {
    await befriend(ALICE, BOB);
    await as(ALICE, () => rows(DUEL, [ALICE, BOB]));
    await db.exec(`update duels set created_at = '2999-01-01'`);
    const file = join(migrations, '20261209020000_review_followups.sql');
    await db.exec(extractCleanUp(readFileSync(file, 'utf8')));
    expect(await rows('select 1 from duels where created_at > now()')).toHaveLength(0);
  });
});

describe('a database that already holds a duel the page cannot read', () => {
  it('still takes the migration, and refuses such duels from then on', async () => {
    const old = new PGlite();
    await old.exec(SUPABASE_STAND_IN);
    const [first, second, third] = readdirSync(migrations).sort();
    await old.exec(readFileSync(join(migrations, first!), 'utf8'));
    await old.exec(readFileSync(join(migrations, second!), 'utf8'));
    await old.exec(`
      insert into auth.users (id) values ('${ALICE}'), ('${BOB}');
      insert into profiles (id, noun, adjective) values ('${ALICE}', 1, 1), ('${BOB}', 2, 2);
    `);
    const bad = `insert into duels (challenger, opponent, lesson, track, question_ids, challenger_results)
      values ('${ALICE}', '${BOB}', 'pharmacodynamie', '', '{q-a,NULL}', '{true,false}')`;
    await old.exec(bad);
    await old.exec(readFileSync(join(migrations, third!), 'utf8'));
    await expect(old.exec(bad)).rejects.toThrow(/check/);
    await old.close();
    // A second embedded database starts here: slow on a busy machine.
  }, 60_000);
});

describe('deleting the account', () => {
  it('removes the profile, the code, the friendships and the duels of that student only', async () => {
    await befriend(ALICE, BOB);
    await befriend(BOB, CAROL);
    await as(ALICE, () => rows(DUEL, [ALICE, BOB]));
    await as(BOB, () => rows(DUEL, [BOB, CAROL]));

    await as(ALICE, () => rows('select delete_account()'));

    expect(await rows('select id from auth.users where id = $1', [ALICE])).toHaveLength(0);
    expect(await rows('select id from profiles')).toHaveLength(2);
    expect(await rows('select * from friend_codes')).toHaveLength(2);
    expect(await rows('select * from friendships')).toHaveLength(1);
    expect(await rows('select * from duels')).toHaveLength(1);
  });
});
