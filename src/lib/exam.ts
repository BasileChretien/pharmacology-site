// "Je prépare un partiel": the reader names the lessons of an exam and its date. New cards
// are spread over the days that remain, and every card comes back once just before the exam.
import type { KeyValueStore } from './progress-store';
import { visibleTo } from './progress-summary';
import { buildQueue, type DeckCard, type Queue } from './queue';
import type { Progress } from './srs';

export interface ExamPlan {
  /** Lesson slugs. */
  lessons: string[];
  /** The exam day in the reader's own time, as YYYY-MM-DD. */
  date: string;
}

export interface ExamQueue extends Queue {
  /** Whole days until the exam day: 0 on the day itself. */
  daysLeft: number;
  /** New cards planned for today, those already seen today included. */
  perDay: number;
  /** Started cards brought back for the last review before the exam. */
  last: DeckCard[];
}

/** The last days before the exam: no new card is planned there, every card comes back once. */
export const FINAL_DAYS = 3;
export const EXAM_KEY = 'partiel-v1';
/** The mode menu of the review page; 'exam' opens it on the plan. */
export const MODE_KEY = 'mode-revision';

const DAY = 86_400_000;
const DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

/** Midnight that starts the given day, in the reader's own time; null if it is not a date. */
export function localDay(date: string): Date | null {
  const match = DATE.exec(date);
  if (!match) return null;
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const start = new Date(year, month - 1, day);
  // 2026-02-31 would roll over to March: such a date is refused.
  return start.getMonth() === month - 1 && start.getDate() === day ? start : null;
}

/** Whole days from today to the exam day; negative once it has passed. */
export function daysUntil(plan: ExamPlan, now: Date): number {
  const exam = localDay(plan.date);
  if (!exam) return -1;
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.round((exam.getTime() - today.getTime()) / DAY);
}

/** New cards to see today so that all are seen before the last days. */
export function newCardsToday(unseenThisMorning: number, daysLeft: number): number {
  const days = Math.max(1, daysLeft - FINAL_DAYS);
  return Math.ceil(unseenThisMorning / days);
}

function sameLocalDay(a: Date, b: Date): boolean {
  return a.toDateString() === b.toDateString();
}

/** The session of a reader who prepares an exam. The plan's date must not have passed. */
export function buildExamQueue(
  deck: readonly DeckCard[],
  progress: Progress,
  { track, plan, now }: { track: string; plan: ExamPlan; now: Date },
): ExamQueue {
  // The reader's own cards of the exam: everything below counts within this set only.
  const cards = deck.filter(
    (card) => plan.lessons.includes(card.lesson) && visibleTo(card, track),
  );
  // Free mode: nothing is locked and no site-wide limit applies; the plan sets its own.
  const open = buildQueue(cards, progress, { track, mode: 'free', now });
  const daysLeft = daysUntil(plan, now);

  const seenToday = cards.filter((card) => {
    const p = progress[card.id];
    return p !== undefined && sameLocalDay(new Date(p.introduced), now);
  }).length;
  const perDay = newCardsToday(open.fresh.length + seenToday, daysLeft);
  // Fundamentals first, then the order of the lessons.
  const unseen = [...open.fresh].sort((a, b) => a.tier - b.tier);
  const fresh = unseen.slice(0, Math.max(0, perDay - seenToday));

  // In the last days, a started card not reviewed since they began comes back once.
  const exam = localDay(plan.date);
  // By the calendar, not by hours: a clock change inside the last days must not move their start.
  const lastDaysStart = exam
    ? new Date(exam.getFullYear(), exam.getMonth(), exam.getDate() - FINAL_DAYS).getTime()
    : Infinity;
  const last =
    daysLeft > FINAL_DAYS
      ? []
      : cards.filter((card) => {
          const p = progress[card.id];
          if (p === undefined || open.due.includes(card)) return false;
          return p.lastReviewAt === null || new Date(p.lastReviewAt).getTime() < lastDaysStart;
        });

  const dueNow = open.due.filter((card) => new Date(progress[card.id]!.dueAt).getTime() <= now.getTime());
  const ahead = open.due.filter((card) => !dueNow.includes(card));
  return {
    ...open,
    fresh,
    session: [...dueNow, ...last, ...fresh, ...ahead],
    locked: 0,
    waiting: unseen.length - fresh.length,
    daysLeft,
    perDay,
    last,
  };
}

/** A stored or typed plan, checked: null when it is not one. */
export function readPlan(data: unknown): ExamPlan | null {
  if (typeof data !== 'object' || data === null) return null;
  const { lessons, date } = data as Record<string, unknown>;
  if (!Array.isArray(lessons) || typeof date !== 'string' || localDay(date) === null) return null;
  const slugs = [...new Set(lessons.filter((slug): slug is string => typeof slug === 'string'))];
  return slugs.length > 0 ? { lessons: slugs, date } : null;
}

export function loadPlan(store: KeyValueStore): ExamPlan | null {
  try {
    const text = store.getItem(EXAM_KEY);
    return text === null ? null : readPlan(JSON.parse(text));
  } catch {
    // Storage is blocked or holds something else: the reader has no plan.
    return null;
  }
}

/** Returns false when the plan could not be saved, so that the page can say so. */
export function savePlan(store: KeyValueStore, plan: ExamPlan): boolean {
  try {
    store.setItem(EXAM_KEY, JSON.stringify(plan));
    return true;
  } catch {
    return false;
  }
}

export function clearPlan(store: KeyValueStore): void {
  try {
    store.removeItem(EXAM_KEY);
  } catch {
    // Nothing was stored.
  }
}

/** The line that tells the reader where the plan stands. */
export function planLabel(queue: ExamQueue, lessons: number): string {
  const scope = `${lessons} ${lessons > 1 ? 'leçons' : 'leçon'}`;
  const when =
    queue.daysLeft === 0
      ? "Partiel aujourd'hui"
      : `Partiel dans ${queue.daysLeft} ${queue.daysLeft > 1 ? 'jours' : 'jour'}`;
  const unseen = queue.fresh.length + queue.waiting;
  if (queue.daysLeft <= FINAL_DAYS) {
    const left = unseen > 0 ? `, ${unseen} jamais vues` : '';
    return `${when} · ${scope} · derniers jours : chaque carte repasse une fois${left}.`;
  }
  if (unseen === 0) return `${when} · ${scope} · toutes les cartes ont été vues.`;
  return `${when} · ${scope} · ${queue.perDay} ${queue.perDay > 1 ? 'nouvelles cartes' : 'nouvelle carte'} aujourd'hui.`;
}
