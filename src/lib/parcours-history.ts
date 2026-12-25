// What the page of shared parcours shows, kept in the browser's own history: one address can stand
// for a parcours received or for a copy being changed, so the address alone cannot tell what Back
// should give back.
import type { Parcours } from './parcours';

/** A parcours read from a link: `hash` is the part of the link after the #. */
export interface Reading {
  kind: 'lire';
  hash: string;
}

export interface Composing {
  kind: 'composer';
  /** Tells one composition from another: several entries can share one. */
  work: number;
  draft: Parcours;
  /** When the draft last changed: of two copies of a composition, the later one counts. */
  at: number;
  /** The unusable link this composition came in place of, as `hash` above; otherwise null. */
  lost: string | null;
}

export type Screen = Reading | Composing;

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
  const { kind, hash, work, draft, at, lost } = screen;
  if (kind === 'lire' && typeof hash === 'string') return { kind, hash };
  if (kind === 'composer' && typeof work === 'number' && typeof at === 'number' && isDraft(draft)) {
    return { kind, work, draft, at, lost: typeof lost === 'string' ? lost : null };
  }
  return null;
}

export function saveScreen(history: PageHistory, screen: Screen): void {
  try {
    history.replaceState({ parcours: screen }, '');
  } catch {
    // Some browsers refuse many writes in a row: the entry then keeps the one before.
  }
}

/** True when both show the same thing: the same link, or the same state of the same composition. */
export function sameScreen(a: Screen, b: Screen): boolean {
  if (a.kind === 'lire') return b.kind === 'lire' && a.hash === b.hash;
  return b.kind === 'composer' && a.work === b.work && a.at === b.at;
}
