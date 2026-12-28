import { describe, expect, it, vi } from 'vitest';
import {
  ADJECTIVES,
  NOUNS,
  formatCode,
  isEmail,
  isLoginCode,
  linkReturn,
  markAnswered,
  normaliseCode,
  pseudonym,
  randomPseudonym,
  readDuel,
  readProfile,
  sendThen,
  sortDuels,
  type Duel,
} from '../src/lib/social';

const ME = '11111111-1111-4111-8111-111111111111';
const FRIEND = '22222222-2222-4222-8222-222222222222';

describe('pseudonym', () => {
  it('is made of a noun and an adjective from fixed lists', () => {
    expect(pseudonym({ noun: 0, adjective: 0 })).toBe(`${NOUNS[0]} ${ADJECTIVES[0]}`);
  });

  it('falls back to a neutral name for a number outside the lists', () => {
    expect(pseudonym({ noun: 999, adjective: 0 })).toBe('Étudiant mystère');
    expect(pseudonym({ noun: 0, adjective: -1 })).toBe('Étudiant mystère');
  });

  it('draws inside the lists', () => {
    expect(randomPseudonym(() => 0)).toEqual({ noun: 0, adjective: 0 });
    expect(randomPseudonym(() => 0.999999)).toEqual({
      noun: NOUNS.length - 1,
      adjective: ADJECTIVES.length - 1,
    });
  });

  it('keeps adjectives that read the same after a masculine or a feminine noun', () => {
    // Every adjective ends in "e" or is invariable, so no agreement is ever wrong.
    for (const adjective of ADJECTIVES) expect(adjective).toMatch(/(e|zen)$/);
  });

  it('holds no duplicate, and at most 100 words a list as the database allows', () => {
    expect(new Set(NOUNS).size).toBe(NOUNS.length);
    expect(new Set(ADJECTIVES).size).toBe(ADJECTIVES.length);
    expect(NOUNS.length).toBeLessThanOrEqual(100);
    expect(ADJECTIVES.length).toBeLessThanOrEqual(100);
  });
});

describe('friend code', () => {
  it('is read whatever the case, the spaces and the dashes', () => {
    expect(normaliseCode(' a1b2-c3d4-e5 ')).toBe('A1B2C3D4E5');
    expect(normaliseCode('a1b2 c3d4 e5')).toBe('A1B2C3D4E5');
  });

  it('takes the letter O for a zero', () => {
    expect(normaliseCode('AOB2C3D4E5')).toBe('A0B2C3D4E5');
  });

  it('refuses anything that is not ten hexadecimal characters', () => {
    expect(normaliseCode('A1B2')).toBeNull();
    expect(normaliseCode('A1B2C3D4E5F6')).toBeNull();
    expect(normaliseCode('Z1B2C3D4E5')).toBeNull();
    expect(normaliseCode('')).toBeNull();
  });

  it('is shown in groups', () => {
    expect(formatCode('A1B2C3D4E5')).toBe('A1B2-C3D4-E5');
  });
});

describe('isLoginCode', () => {
  it('accepts the digits of a message, spaces included, and nothing else', () => {
    // Supabase lets the owner choose a length from 6 to 10 digits.
    for (const typed of ['123456', ' 123 456 ', '1234567890']) expect(isLoginCode(typed)).toBe(true);
    for (const typed of ['', '12345', '12345678901', 'C1E7-C1F9-58']) expect(isLoginCode(typed)).toBe(false);
  });
});

describe('linkReturn', () => {
  it('tells a sign-in, an expired link, another failure and an ordinary visit apart', () => {
    expect(linkReturn('#access_token=a&refresh_token=b&token_type=bearer')).toBe('signed-in');
    expect(linkReturn('#error=access_denied&error_code=otp_expired&error_description=x')).toBe('expired');
    expect(linkReturn('#error=server_error&error_code=unexpected_failure')).toBe('failed');
    expect(linkReturn('#error_description=x')).toBe('failed');
    expect(linkReturn('')).toBeNull();
    expect(linkReturn('#mon-compte')).toBeNull();
  });
});

describe('isEmail', () => {
  it('accepts an ordinary address and refuses the rest', () => {
    expect(isEmail('prenom.nom@etu.unicaen.fr')).toBe(true);
    expect(isEmail(' prenom@exemple.fr ')).toBe(true);
    expect(isEmail('prenom@exemple')).toBe(false);
    expect(isEmail('prenom exemple.fr')).toBe(false);
    expect(isEmail('')).toBe(false);
  });
});

const row = {
  id: '33333333-3333-4333-8333-333333333333',
  challenger: ME,
  opponent: FRIEND,
  lesson: 'pharmacodynamie',
  track: 'medecine',
  question_ids: ['q-a', 'q-b'],
  challenger_results: [true, false],
  opponent_results: null,
  created_at: '2026-12-09T10:00:00+00:00',
  answered_at: null,
};

describe('rows from the server are not trusted', () => {
  it('reads a well-formed profile', () => {
    expect(readProfile({ id: ME, noun: 2, adjective: 3 })).toEqual({ id: ME, noun: 2, adjective: 3 });
  });

  it('drops a profile with a missing or mistyped field', () => {
    expect(readProfile({ id: ME, noun: '2', adjective: 3 })).toBeNull();
    expect(readProfile({ noun: 2, adjective: 3 })).toBeNull();
    expect(readProfile(null)).toBeNull();
  });

  it('reads a well-formed duel', () => {
    expect(readDuel(row)).toEqual({
      id: row.id,
      challenger: ME,
      opponent: FRIEND,
      lesson: 'pharmacodynamie',
      track: 'medecine',
      questionIds: ['q-a', 'q-b'],
      challengerResults: [true, false],
      opponentResults: null,
      createdAt: row.created_at,
      answeredAt: null,
    });
  });

  it('drops a duel whose date cannot be read, so that no page has to format it', () => {
    expect(readDuel({ ...row, created_at: 'infinity' })).toBeNull();
    expect(readDuel({ ...row, created_at: '' })).toBeNull();
    expect(readDuel({ ...row, answered_at: 'infinity', opponent_results: [true, true] })).toBeNull();
  });

  it('drops a duel whose results do not match its questions', () => {
    expect(readDuel({ ...row, challenger_results: [true] })).toBeNull();
    expect(readDuel({ ...row, opponent_results: [true, false, true] })).toBeNull();
    expect(readDuel({ ...row, question_ids: 'q-a' })).toBeNull();
    expect(readDuel({ ...row, challenger_results: ['yes', 'no'] })).toBeNull();
  });
});

describe('sortDuels', () => {
  const duel = (id: string, change: Partial<Duel>): Duel => ({ ...readDuel(row)!, id, ...change });
  const sent = duel('sent', {});
  const received = duel('received', { challenger: FRIEND, opponent: ME });
  const done = duel('done', { opponentResults: [true, true], answeredAt: '2026-12-09T12:00:00+00:00' });

  it('separates what I must play, what I wait for and what is finished', () => {
    expect(sortDuels([sent, received, done], ME)).toEqual({
      toPlay: [received],
      waiting: [sent],
      finished: [done],
    });
  });

  it('shows the newest first', () => {
    const older = duel('older', { createdAt: '2026-12-01T10:00:00+00:00' });
    expect(sortDuels([older, sent], ME).waiting.map((d) => d.id)).toEqual(['sent', 'older']);
  });
});

describe('sendThen', () => {
  it('answers that the send went through, and runs what follows', async () => {
    const after = vi.fn(async () => undefined);
    expect(await sendThen(async () => undefined, after, vi.fn(), vi.fn())).toBe(true);
    expect(after).toHaveBeenCalledTimes(1);
  });

  it('answers that the send failed, and skips what follows', async () => {
    const failure = new Error('offline');
    const [after, sendFailed, afterFailed] = [vi.fn(async () => undefined), vi.fn(), vi.fn()];
    const sent = await sendThen(() => Promise.reject(failure), after, sendFailed, afterFailed);
    expect(sent).toBe(false);
    expect(after).not.toHaveBeenCalled();
    expect(sendFailed).toHaveBeenCalledWith(failure);
    expect(afterFailed).not.toHaveBeenCalled();
  });

  it('still answers that the send went through when what follows fails: nothing must be sent again', async () => {
    const failure = new Error('offline');
    const [sendFailed, afterFailed] = [vi.fn(), vi.fn()];
    const sent = await sendThen(async () => undefined, () => Promise.reject(failure), sendFailed, afterFailed);
    expect(sent).toBe(true);
    expect(sendFailed).not.toHaveBeenCalled();
    expect(afterFailed).toHaveBeenCalledWith(failure);
  });
});

describe('sendThen, when even the fallback fails', () => {
  it('still answers that the send went through', async () => {
    const failure = new Error('offline');
    const sent = await sendThen(
      async () => undefined,
      () => Promise.reject(failure),
      vi.fn(),
      () => {
        throw failure;
      },
    );
    expect(sent).toBe(true);
  });
});

describe('markAnswered', () => {
  const open = readDuel(row)!;
  const other = { ...open, id: 'other' };

  it('records the answer on the duel just played, and leaves the others and its input alone', () => {
    const marked = markAnswered([open, other], open.id, [true, true], '2026-12-09T12:00:00.000Z');
    expect(marked[0]).toEqual({ ...open, opponentResults: [true, true], answeredAt: '2026-12-09T12:00:00.000Z' });
    expect(marked[1]).toBe(other);
    expect(open.opponentResults).toBeNull();
  });

  it('takes the duel out of what is left to play', () => {
    const me = open.opponent;
    expect(sortDuels([open], me).toPlay).toHaveLength(1);
    const marked = markAnswered([open], open.id, [true, false], '2026-12-09T12:00:00.000Z');
    expect(sortDuels(marked, me)).toMatchObject({ toPlay: [], finished: [{ id: open.id }] });
  });
});
