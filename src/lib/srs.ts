// Spaced repetition for one card, on top of ts-fsrs (FSRS-7 model, MIT licence).
// Progress is kept as plain JSON so that it can be stored and exported as is.
import { DefaultScheduler, Rating as FsrsRating, State } from 'ts-fsrs';

export type Rating = 'again' | 'hard' | 'good' | 'easy';
export const RATINGS: readonly Rating[] = ['again', 'hard', 'good', 'easy'];

/** A card counts as mastered once its review interval reaches this many days. */
export const MASTERY_DAYS = 7;

/** The scheduler's card, with dates as ISO strings, plus the day it was first shown. */
export interface CardProgress {
  cardId: string | number;
  dueAt: string;
  lastReviewAt: string | null;
  stability: number;
  stabilityFast: number;
  difficulty: number;
  state: number;
  scheduleStatus: string;
  reps: number;
  lapses: number;
  scheduledDays: number;
  learningStep: number;
  /** When the card was first shown, to count new cards per day. */
  introduced: string;
}

/** Progress of every started card, by card id. */
export type Progress = Record<string, CardProgress>;

const scheduler = await DefaultScheduler();
type SchedulerCard = ReturnType<typeof scheduler.newCard>;

const GRADES = {
  again: FsrsRating.Again,
  hard: FsrsRating.Hard,
  good: FsrsRating.Good,
  easy: FsrsRating.Easy,
} as const;

function toScheduler(progress: CardProgress): SchedulerCard {
  const { introduced: _introduced, dueAt, lastReviewAt, ...rest } = progress;
  return {
    ...rest,
    dueAt: new Date(dueAt),
    lastReviewAt: lastReviewAt === null ? null : new Date(lastReviewAt),
  } as SchedulerCard;
}

function fromScheduler(card: SchedulerCard, introduced: string): CardProgress {
  return {
    cardId: card.cardId,
    dueAt: card.dueAt.toISOString(),
    lastReviewAt: card.lastReviewAt ? card.lastReviewAt.toISOString() : null,
    stability: card.stability,
    stabilityFast: card.stabilityFast,
    difficulty: card.difficulty,
    state: card.state,
    scheduleStatus: card.scheduleStatus,
    reps: card.reps,
    lapses: card.lapses,
    scheduledDays: card.scheduledDays,
    learningStep: card.learningStep,
    introduced,
  };
}

export function newProgress(now: Date): CardProgress {
  return fromScheduler(scheduler.newCard({ now }), now.toISOString());
}

export function review(progress: CardProgress, rating: Rating, now: Date): CardProgress {
  const { card } = scheduler.review({ card: toScheduler(progress), grade: GRADES[rating], now });
  return fromScheduler(card, progress.introduced);
}

/** When the card would come back for each possible answer. */
export function previewDueDates(progress: CardProgress, now: Date): Record<Rating, string> {
  const due = (rating: Rating): string => review(progress, rating, now).dueAt;
  return { again: due('again'), hard: due('hard'), good: due('good'), easy: due('easy') };
}

export function isLearning(progress: CardProgress): boolean {
  return progress.state === State.Learning || progress.state === State.Relearning;
}

export function isMastered(progress: CardProgress): boolean {
  return progress.state === State.Review && progress.scheduledDays >= MASTERY_DAYS;
}
