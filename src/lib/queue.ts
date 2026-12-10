// Decides which cards a reader sees now: track, tiers, due dates and new cards.
import { isLearning, isMastered } from './card-state';
import { visibleTo } from './progress-summary';
import type { Progress } from './srs';

export interface DeckSource {
  title: string;
  url?: string;
}

export interface DeckCard {
  /** Unique across the site: "<lesson slug>/<card id>". */
  id: string;
  lesson: string;
  lessonTitle: string;
  tier: 1 | 2 | 3;
  tracks: string[];
  front: string;
  back: string;
  sources: DeckSource[];
}

export type Mode = 'guided' | 'free';

export interface QueueOptions {
  /** Track id, or '' for every track. */
  track: string;
  /** Lesson slug, or '' (or nothing) for every lesson. */
  lesson?: string;
  mode: Mode;
  now: Date;
}

export interface Queue {
  /** Started cards to review now, oldest due date first. */
  due: DeckCard[];
  /** New cards offered now. */
  fresh: DeckCard[];
  /** Cards due now, then new cards, then learning cards shown a little early. */
  session: DeckCard[];
  /** New cards whose tier is still locked. */
  locked: number;
  /** New cards held back by the daily limit. */
  waiting: number;
  /** Earliest due date among started cards not in the session. */
  nextDue: string | null;
}

export const NEW_PER_DAY = 10;
export const UNLOCK_FRACTION = 0.8;
export const LEARN_AHEAD_MINUTES = 20;

function sameLocalDay(a: Date, b: Date): boolean {
  return a.toDateString() === b.toDateString();
}

/** A tier opens when, for each lower tier of the lesson, enough cards are mastered. */
function isUnlocked(card: DeckCard, lessonCards: readonly DeckCard[], progress: Progress): boolean {
  const lowerTiers = [...new Set(lessonCards.filter((c) => c.tier < card.tier).map((c) => c.tier))];
  return lowerTiers.every((tier) => {
    const cards = lessonCards.filter((c) => c.tier === tier);
    const mastered = cards.filter((c) => {
      const p = progress[c.id];
      return p !== undefined && isMastered(p);
    });
    return mastered.length / cards.length >= UNLOCK_FRACTION;
  });
}

export function buildQueue(
  deck: readonly DeckCard[],
  progress: Progress,
  { track, lesson = '', mode, now }: QueueOptions,
): Queue {
  const cards = deck.filter(
    (card) => visibleTo(card, track) && (lesson === '' || card.lesson === lesson),
  );
  const started = cards.filter((card) => progress[card.id] !== undefined);
  const dueTime = (card: DeckCard): number => new Date(progress[card.id]!.dueAt).getTime();
  const horizon = (card: DeckCard): number =>
    now.getTime() + (isLearning(progress[card.id]!) ? LEARN_AHEAD_MINUTES * 60_000 : 0);

  const due = started
    .filter((card) => dueTime(card) <= horizon(card))
    .sort((a, b) => dueTime(a) - dueTime(b));
  const later = started.filter((card) => !due.includes(card)).map(dueTime);
  // A card just answered wrongly is due in a minute: other cards go first.
  const dueNow = due.filter((card) => dueTime(card) <= now.getTime());
  const ahead = due.filter((card) => dueTime(card) > now.getTime());

  const unstarted = cards.filter((card) => progress[card.id] === undefined);
  const open =
    mode === 'free'
      ? unstarted
      : unstarted.filter((card) =>
          isUnlocked(card, cards.filter((c) => c.lesson === card.lesson), progress),
        );

  // The daily limit counts every card first shown today, whatever the track or lesson shown now.
  const introducedToday = Object.values(progress).filter((p) =>
    sameLocalDay(new Date(p.introduced), now),
  ).length;
  const allowance = mode === 'free' ? open.length : Math.max(0, NEW_PER_DAY - introducedToday);
  const fresh = open.slice(0, allowance);

  return {
    due,
    fresh,
    session: [...dueNow, ...fresh, ...ahead],
    locked: unstarted.length - open.length,
    waiting: open.length - fresh.length,
    nextDue: later.length > 0 ? new Date(Math.min(...later)).toISOString() : null,
  };
}
