// Optional account: keeps the review progress of two devices in step. The rules here are
// pure; sync-supabase.ts talks to the server and account-dom.ts wires the page.
import { SocialError } from './social';
import type { CardProgress, Progress } from './srs';

export interface RemoteProgress {
  cards: Progress;
  /** The server's count of writes: a device writes only over the version it read. */
  version: number;
}

export interface SyncApi {
  currentUser(): Promise<{ id: string; email: string } | null>;
  onSignInChange(listener: (userId: string | null) => void): void;
  sendLoginCode(email: string, returnTo: string): Promise<void>;
  confirmLoginCode(email: string, code: string): Promise<void>;
  signOut(): Promise<void>;
  /** The progress kept on the server, or null when none was ever saved. */
  pull(me: string): Promise<RemoteProgress | null>;
  /**
   * Saves over the version last read (null: nothing was saved yet). Returns false when
   * another device wrote in between: read again, merge, try again.
   */
  push(me: string, cards: Progress, readVersion: number | null): Promise<boolean>;
  /**
   * Empties the progress kept on the server; the account stays, with an empty copy. Not a
   * deletion: a first write that arrives late would create the copy again, with the old cards.
   */
  erase(me: string): Promise<void>;
  /** Removes the account and everything attached to it on the server. Cannot be undone. */
  deleteAccount(account: string, signal?: AbortSignal): Promise<void>;
}

/** How many times a device reads, merges and writes again when another one keeps writing. */
export const MAX_TRIES = 3;

const reviewedAt = (card: CardProgress): number =>
  card.lastReviewAt === null ? -Infinity : Date.parse(card.lastReviewAt);

/** Of two states of one card, the one reviewed last; it keeps the earlier first sight. */
function later(one: CardProgress, other: CardProgress): CardProgress {
  const [a, b] = [reviewedAt(one), reviewedAt(other)];
  const kept = a !== b ? (a > b ? one : other) : one.reps >= other.reps ? one : other;
  const introduced =
    Date.parse(one.introduced) <= Date.parse(other.introduced) ? one.introduced : other.introduced;
  return { ...kept, introduced };
}

/** Every card of both devices; for a card on both, the state reviewed last. */
export function mergeProgress(mine: Progress, theirs: Progress): Progress {
  const merged: Progress = { ...theirs };
  for (const [id, card] of Object.entries(mine)) {
    const other = theirs[id];
    merged[id] = other === undefined ? card : later(card, other);
  }
  return merged;
}

export function sameProgress(one: Progress, other: Progress): boolean {
  const ids = Object.keys(one);
  if (ids.length !== Object.keys(other).length) return false;
  return ids.every((id) => {
    const [a, b] = [one[id]!, other[id]];
    return (
      b !== undefined &&
      a.dueAt === b.dueAt &&
      a.lastReviewAt === b.lastReviewAt &&
      a.reps === b.reps &&
      a.introduced === b.introduced
    );
  });
}

/**
 * Brings this device and the server to the same progress, and returns it. Nothing is
 * written when the server already holds it, or once `still` says the reader stopped the
 * sync meanwhile. Throws a SocialError when the server cannot be reached or keeps changing.
 */
export async function synchronize(
  api: SyncApi,
  me: string,
  local: Progress,
  still: () => boolean = () => true,
): Promise<Progress> {
  let merged = local;
  for (let attempt = 0; attempt < MAX_TRIES; attempt += 1) {
    const remote = await api.pull(me);
    merged = mergeProgress(merged, remote?.cards ?? {});
    if (remote ? sameProgress(merged, remote.cards) : Object.keys(merged).length === 0) return merged;
    if (!still()) return merged;
    if (await api.push(me, merged, remote?.version ?? null)) return merged;
  }
  throw new SocialError('network');
}
