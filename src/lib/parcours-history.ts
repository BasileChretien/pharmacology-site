// What the page of shared parcours shows, kept in the browser's own history: one address can stand
// for a parcours received or for a copy being changed, so the address alone cannot tell what Back
// should give back.
import type { Parcours } from './parcours';
import type { KeyValueStore } from './progress-store';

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
  return readScreen((history.state as { parcours?: unknown } | null)?.parcours);
}

function readScreen(value: unknown): Screen | null {
  if (typeof value !== 'object' || value === null) return null;
  const screen = value as Record<string, unknown>;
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

const WORKS_KEY = 'parcours-compositions';
/** Compositions kept for the tab: more than a visit makes, few enough to stay small. */
const WORKS_MAX = 20;

/**
 * The compositions of this tab as they last stood. An entry of the history can be read only from
 * that entry, so after a reload nothing else says that a later state exists further on.
 */
export function loadWorks(store: KeyValueStore): Map<number, Composing> {
  try {
    const saved: unknown = JSON.parse(store.getItem(WORKS_KEY) ?? '[]');
    const works = Array.isArray(saved) ? saved.map(readScreen) : [];
    return new Map(works.flatMap((work) => (work?.kind === 'composer' ? [[work.work, work] as const] : [])));
  } catch {
    // Blocked or unreadable storage: only what this load of the page has met is known.
    return new Map();
  }
}

export function saveWorks(store: KeyValueStore, works: ReadonlyMap<number, Composing>): void {
  const latest = [...works.values()].sort((a, b) => b.at - a.at).slice(0, WORKS_MAX);
  try {
    store.setItem(WORKS_KEY, JSON.stringify(latest));
  } catch {
    // Blocked or full storage: the history entries still hold each composition.
  }
}

/** True when both show the same thing: the same link, or the same state of the same composition. */
export function sameScreen(a: Screen, b: Screen): boolean {
  if (a.kind === 'lire') return b.kind === 'lire' && a.hash === b.hash;
  return b.kind === 'composer' && a.work === b.work && a.at === b.at;
}
