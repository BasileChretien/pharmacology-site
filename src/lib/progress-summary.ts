// Counts for the reader: how many cards are started, mastered and due, for the whole
// deck, for one lesson, or from the saved progress alone.
import { isMastered } from './card-state';
import type { CardProgress, Progress } from './srs';

/** The part of a card that counting needs. */
export interface CountedCard {
  id: string;
  tracks: readonly string[];
}

export interface Summary {
  total: number;
  started: number;
  mastered: number;
  /** Started cards whose due date has passed. */
  due: number;
}

export interface LessonSummary extends Summary {
  lesson: string;
  lessonTitle: string;
}

/** True when the card is shown to a reader of this track ('' means every track). */
export function visibleTo(card: CountedCard, track: string): boolean {
  return track === '' || card.tracks.includes('all') || card.tracks.includes(track);
}

function isDue(progress: CardProgress, now: Date): boolean {
  return new Date(progress.dueAt).getTime() <= now.getTime();
}

export function summarize(
  cards: readonly CountedCard[],
  progress: Progress,
  track: string,
  now: Date,
): Summary {
  const shown = cards.filter((card) => visibleTo(card, track));
  const started = shown
    .map((card) => progress[card.id])
    .filter((p): p is CardProgress => p !== undefined);
  return {
    total: shown.length,
    started: started.length,
    mastered: started.filter(isMastered).length,
    due: started.filter((p) => isDue(p, now)).length,
  };
}

/** One line per lesson that has a card for this track, in the order of the deck. */
export function summarizeByLesson<T extends CountedCard & { lesson: string; lessonTitle: string }>(
  deck: readonly T[],
  progress: Progress,
  track: string,
  now: Date,
): LessonSummary[] {
  const byLesson = new Map<string, T[]>();
  for (const card of deck) byLesson.set(card.lesson, [...(byLesson.get(card.lesson) ?? []), card]);
  return [...byLesson.entries()]
    .map(([lesson, cards]) => ({
      lesson,
      lessonTitle: cards[0]!.lessonTitle,
      ...summarize(cards, progress, track, now),
    }))
    .filter((line) => line.total > 0);
}

/**
 * Started cards due now, from the saved progress alone. The menu uses it on every page,
 * where the deck is not loaded: a card since removed from the site is still counted.
 */
export function countDue(progress: Progress, now: Date): number {
  return Object.values(progress).filter((p) => isDue(p, now)).length;
}

/** The sentence under a lesson and on the review page. */
export function summaryLabel({ total, started, mastered, due }: Summary): string {
  const cards = `${total} ${total > 1 ? 'cartes' : 'carte'} de révision`;
  if (started === 0) return `${cards}, aucune commencée.`;
  const begun = `${started} ${started > 1 ? 'commencées' : 'commencée'}`;
  const known = `${mastered} ${mastered > 1 ? 'maîtrisées' : 'maîtrisée'}`;
  return `${cards} : ${begun}, ${known}, ${due} à revoir maintenant.`;
}
