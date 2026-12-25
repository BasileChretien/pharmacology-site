// What the page of shared parcours shows, kept in the browser's own history: one address can stand
// for a parcours received or for a copy being changed, so the address alone cannot tell what Back
// should give back.
import type { Parcours } from './parcours';

export type Screen =
  /** A parcours read from a link: `hash` is the part of the link after the #. */
  | { kind: 'lire'; hash: string }
  /** A composition. `work` tells one from another; `lost` when it followed an unusable link. */
  | { kind: 'composer'; work: number; draft: Parcours; lost: boolean };

export type PageHistory = Pick<History, 'state' | 'pushState' | 'replaceState'>;

function isDraft(value: unknown): value is Parcours {
  if (typeof value !== 'object' || value === null) return false;
  const { name, lessons, date } = value as Record<string, unknown>;
  return (
    typeof name === 'string' &&
    Array.isArray(lessons) &&
    lessons.every((slug) => typeof slug === 'string') &&
    (date === null || typeof date === 'string')
  );
}

/** The screen of the current history entry; null for an entry this page has not marked yet. */
export function savedScreen(history: PageHistory): Screen | null {
  const screen = (history.state as { parcours?: Record<string, unknown> } | null)?.parcours;
  if (!screen) return null;
  const { kind, hash, work, draft, lost } = screen;
  if (kind === 'lire' && typeof hash === 'string') return { kind, hash };
  if (kind === 'composer' && typeof work === 'number' && isDraft(draft))
    return { kind, work, draft, lost: lost === true };
  return null;
}

export function saveScreen(history: PageHistory, screen: Screen): void {
  try {
    history.replaceState({ parcours: screen }, '');
  } catch {
    // Some browsers refuse many writes in a row: the entry then keeps the one before.
  }
}

export function sameScreen(a: Screen, b: Screen): boolean {
  return a.kind === 'lire' ? b.kind === 'lire' && a.hash === b.hash : b.kind === 'composer' && a.work === b.work;
}
