// What a saved card's state means. Kept apart from srs.ts so that a page which only
// counts cards does not load the scheduler.
import { State } from 'ts-fsrs';
import type { CardProgress } from './srs';

/** A card counts as mastered once its review interval reaches this many days. */
export const MASTERY_DAYS = 7;

export function isLearning(progress: CardProgress): boolean {
  return progress.state === State.Learning || progress.state === State.Relearning;
}

export function isMastered(progress: CardProgress): boolean {
  return progress.state === State.Review && progress.scheduledDays >= MASTERY_DAYS;
}
