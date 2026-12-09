// Rules of a duel between two friends: which questions are drawn, and how two sets of
// answers compare. Runs in the browser, and in tests without one.
import type { Question } from './schemas';

/** How many questions a duel has, when the lesson holds that many for the track. */
export const DUEL_SIZE = 10;

export type Outcome = 'won' | 'lost' | 'tied' | 'waiting';

export interface Comparison {
  mine: number;
  /** Null until the other player has answered. */
  theirs: number | null;
  total: number;
  outcome: Outcome;
}

/**
 * A question counts for the tracks it lists. With no track chosen the duel is played on
 * the shared core, so that two students of different tracks meet on equal terms.
 */
export function eligible(question: Question, track: string): boolean {
  return question.tracks.includes('all') || (track !== '' && question.tracks.includes(track));
}

/** Ids of the questions of a new duel, in the order they will be asked. */
export function draw(
  questions: readonly Question[],
  track: string,
  random: () => number,
  size: number = DUEL_SIZE,
): string[] {
  const pool = questions.filter((question) => eligible(question, track)).map((question) => question.id);
  // Fisher-Yates, on a copy.
  for (let last = pool.length - 1; last > 0; last--) {
    const other = Math.floor(random() * (last + 1));
    [pool[last], pool[other]] = [pool[other]!, pool[last]!];
  }
  return pool.slice(0, size);
}

/** The questions of a duel, in its order; null where the lesson no longer has the question. */
export function resolve(ids: readonly string[], questions: readonly Question[]): (Question | null)[] {
  const byId = new Map(questions.map((question) => [question.id, question]));
  return ids.map((id) => byId.get(id) ?? null);
}

const count = (results: readonly boolean[]): number => results.filter(Boolean).length;

export function compare(mine: readonly boolean[], theirs: readonly boolean[] | null): Comparison {
  const total = mine.length;
  if (theirs === null) return { mine: count(mine), theirs: null, total, outcome: 'waiting' };
  const [a, b] = [count(mine), count(theirs)];
  return { mine: a, theirs: b, total, outcome: a > b ? 'won' : a < b ? 'lost' : 'tied' };
}

export function scoreLine(correct: number, total: number): string {
  const plural = correct > 1 ? 's' : '';
  return `${correct} bonne${plural} réponse${plural} sur ${total}`;
}

/** One sentence for the result screen. A lost duel is an invitation, never a reproach. */
export function outcomeMessage(outcome: Outcome, friend: string): string {
  switch (outcome) {
    case 'won':
      return `Bien joué ! Vous devancez ${friend} sur ce duel.`;
    case 'lost':
      return `${friend} prend l'avantage cette fois. Les explications ci-dessous préparent la revanche.`;
    case 'tied':
      return `Égalité parfaite avec ${friend}. Une revanche pour vous départager ?`;
    case 'waiting':
      return `Défi envoyé. En attente de ${friend} : le résultat s'affichera ici dès que votre ami aura joué. Le site n'envoie pas de notification, pensez à le prévenir.`;
  }
}

/** What the student sends to a friend, by the means they choose: the site sends nothing itself. */
export function inviteMessage(lessonTitle: string, pageUrl: string): string {
  return `Je t'ai lancé un défi de pharmacologie sur « ${lessonTitle} ». À toi de jouer : ${pageUrl}`;
}

/** The line at the top of the page for the duels a student has received; empty when there is none. */
export function pendingLabel(challengers: readonly string[]): string {
  if (challengers.length === 0) return '';
  if (challengers.length === 1) return `${challengers[0]} vous a lancé un défi.`;
  return `${challengers.length} défis vous attendent.`;
}

/** A lesson as the duel page needs it: its questions and what they cite. */
export interface DuelLesson {
  slug: string;
  title: string;
  /** True until a named person has checked the lesson: the page then says so. */
  drafted: boolean;
  questions: Question[];
  sources: { id: string; title: string; url?: string }[];
}
