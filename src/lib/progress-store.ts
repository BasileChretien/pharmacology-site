// Keeps a reader's progress in the browser. Nothing leaves the device.
// Stored data is treated as untrusted: anything that does not look right is dropped.
import type { CardProgress, Progress } from './srs';

export const PROGRESS_KEY = 'progression-v1';
const VERSION = 1;
const NUMERIC_FIELDS = [
  'stability',
  'stabilityFast',
  'difficulty',
  'state',
  'reps',
  'lapses',
  'scheduledDays',
  'learningStep',
] as const;

/** The part of the Web Storage interface that is used here. */
export interface KeyValueStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isDateString(value: unknown): value is string {
  return typeof value === 'string' && !Number.isNaN(Date.parse(value));
}

function isCardProgress(value: unknown): value is CardProgress {
  return (
    isRecord(value) &&
    isDateString(value.dueAt) &&
    isDateString(value.introduced) &&
    (value.lastReviewAt === null || isDateString(value.lastReviewAt)) &&
    (typeof value.cardId === 'string' || typeof value.cardId === 'number') &&
    typeof value.scheduleStatus === 'string' &&
    NUMERIC_FIELDS.every((field) => typeof value[field] === 'number' && Number.isFinite(value[field]))
  );
}

/** The valid entries among cards that came from storage, a file or the server. */
export function readCards(cards: unknown): Progress {
  if (!isRecord(cards)) return {};
  const valid = Object.entries(cards).filter(([, value]) => isCardProgress(value));
  return Object.fromEntries(valid) as Progress;
}

/** Returns the valid card entries of a stored document, or null if it is not one. */
function readDocument(data: unknown): Progress | null {
  if (!isRecord(data) || data.version !== VERSION || !isRecord(data.cards)) return null;
  return readCards(data.cards);
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

export function loadProgress(store: KeyValueStore): Progress {
  try {
    const text = store.getItem(PROGRESS_KEY);
    return text === null ? {} : (readDocument(parseJson(text)) ?? {});
  } catch {
    // Storage can be blocked by the browser; the reader then starts from nothing.
    return {};
  }
}

/** Returns false when the progress could not be saved, so that the page can say so. */
export function saveProgress(store: KeyValueStore, progress: Progress): boolean {
  try {
    store.setItem(PROGRESS_KEY, JSON.stringify({ version: VERSION, cards: progress }));
    return true;
  } catch {
    return false;
  }
}

export function clearProgress(store: KeyValueStore): boolean {
  try {
    store.removeItem(PROGRESS_KEY);
    return true;
  } catch {
    return false;
  }
}

export function exportProgress(progress: Progress, now: Date): string {
  const document = { version: VERSION, exported: now.toISOString(), cards: progress };
  return JSON.stringify(document, null, 2);
}

export function importProgress(text: string): Progress {
  const progress = readDocument(parseJson(text));
  if (progress === null) {
    throw new Error('This file is not a progress export from this site.');
  }
  return progress;
}
