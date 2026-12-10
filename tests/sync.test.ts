import { describe, expect, it } from 'vitest';
import { SocialError } from '../src/lib/social';
import { newProgress, review, type CardProgress, type Progress } from '../src/lib/srs';
import { MAX_TRIES, mergeProgress, sameProgress, synchronize, type RemoteProgress, type SyncApi } from '../src/lib/sync';

const day = (n: number): Date => new Date(Date.UTC(2026, 11, n, 10));

/** A card first seen on one day and last answered on another. */
function card(first: number, last: number): CardProgress {
  let p = review(newProgress(day(first)), 'good', day(first));
  if (last !== first) p = review(p, 'good', day(last));
  return p;
}

/** A server in memory. `interfere` plays another device that writes just before each push. */
function server(start: RemoteProgress | null, interfere: (now: RemoteProgress | null) => RemoteProgress | null = (s) => s) {
  let saved = start;
  const calls = { pull: 0, push: 0 };
  const api = {
    async pull() {
      calls.pull += 1;
      return saved;
    },
    async push(_me: string, cards: Progress, readVersion: number | null) {
      calls.push += 1;
      saved = interfere(saved);
      if ((saved?.version ?? null) !== readVersion) return false;
      saved = { cards, version: (readVersion ?? 0) + 1 };
      return true;
    },
  } as unknown as SyncApi;
  return { api, calls, saved: () => saved };
}

describe('mergeProgress', () => {
  it('keeps the cards of both devices', () => {
    const merged = mergeProgress({ a: card(1, 1) }, { b: card(2, 2) });
    expect(Object.keys(merged).sort()).toEqual(['a', 'b']);
  });

  it('keeps, for a card on both, the state reviewed last, whichever side holds it', () => {
    const [old, recent] = [card(1, 3), card(1, 8)];
    expect(mergeProgress({ a: old }, { a: recent }).a?.lastReviewAt).toBe(recent.lastReviewAt);
    expect(mergeProgress({ a: recent }, { a: old }).a?.lastReviewAt).toBe(recent.lastReviewAt);
  });

  it('keeps the earlier first sight, so that a card is not counted new twice', () => {
    const merged = mergeProgress({ a: card(5, 9) }, { a: card(2, 4) });
    expect(merged.a?.lastReviewAt).toBe(card(5, 9).lastReviewAt);
    expect(merged.a?.introduced).toBe(day(2).toISOString());
  });

  it('prefers the state with more answers when both were reviewed at the same instant', () => {
    const once = card(1, 1);
    const more = { ...once, reps: once.reps + 1 };
    expect(mergeProgress({ a: once }, { a: more }).a?.reps).toBe(more.reps);
  });

  it('changes neither input', () => {
    const mine = { a: card(1, 3) };
    const theirs = { a: card(1, 8) };
    mergeProgress(mine, theirs);
    expect(mine.a.lastReviewAt).toBe(card(1, 3).lastReviewAt);
    expect(theirs.a.lastReviewAt).toBe(card(1, 8).lastReviewAt);
  });
});

describe('sameProgress', () => {
  it('tells equal progress from a different card, date or count', () => {
    const one = { a: card(1, 3) };
    expect(sameProgress(one, { a: card(1, 3) })).toBe(true);
    expect(sameProgress(one, { a: card(1, 4) })).toBe(false);
    expect(sameProgress(one, { a: card(1, 3), b: card(1, 1) })).toBe(false);
    expect(sameProgress(one, { b: card(1, 3) })).toBe(false);
  });
});

describe('synchronize', () => {
  it('saves a first progress on a server that holds none', async () => {
    const { api, saved } = server(null);
    const local = { a: card(1, 3) };
    expect(await synchronize(api, 'me', local)).toEqual(local);
    expect(saved()).toEqual({ cards: local, version: 1 });
  });

  it('writes nothing when there is nothing to keep', async () => {
    const { api, calls } = server(null);
    expect(await synchronize(api, 'me', {})).toEqual({});
    expect(calls.push).toBe(0);
  });

  it('writes nothing when the server already holds the same progress', async () => {
    const cards = { a: card(1, 3) };
    const { api, calls } = server({ cards, version: 4 });
    expect(sameProgress(await synchronize(api, 'me', { a: card(1, 3) }), cards)).toBe(true);
    expect(calls.push).toBe(0);
  });

  it('brings the cards of the other device here and sends the cards of this one there', async () => {
    const { api, saved } = server({ cards: { b: card(2, 2) }, version: 4 });
    const merged = await synchronize(api, 'me', { a: card(1, 3) });
    expect(Object.keys(merged).sort()).toEqual(['a', 'b']);
    expect(saved()?.version).toBe(5);
    expect(Object.keys(saved()!.cards).sort()).toEqual(['a', 'b']);
  });

  it('reads again and merges when another device wrote in between', async () => {
    let done = false;
    const { api, calls, saved } = server({ cards: {}, version: 1 }, (now) => {
      if (done) return now;
      done = true;
      return { cards: { c: card(4, 4) }, version: 2 };
    });
    const merged = await synchronize(api, 'me', { a: card(1, 3) });
    expect(Object.keys(merged).sort()).toEqual(['a', 'c']);
    expect(calls).toEqual({ pull: 2, push: 2 });
    expect(Object.keys(saved()!.cards).sort()).toEqual(['a', 'c']);
  });

  it('reads but writes nothing once the reader stopped the sync', async () => {
    const { api, calls } = server({ cards: { b: card(2, 4) }, version: 1 });
    const merged = await synchronize(api, 'me', { a: card(1, 3) }, () => false);
    expect(calls).toEqual({ pull: 1, push: 0 });
    expect(Object.keys(merged).sort()).toEqual(['a', 'b']);
  });

  it('gives up with an error when the server keeps changing', async () => {
    let version = 1;
    const { api, calls } = server({ cards: {}, version }, () => ({ cards: {}, version: (version += 1) }));
    await expect(synchronize(api, 'me', { a: card(1, 3) })).rejects.toBeInstanceOf(SocialError);
    expect(calls.push).toBe(MAX_TRIES);
  });
});
