// Marking of the exam simulators. The rules are those published for the national medical
// exams (CNG, "Règles générales de notation", 2024-25); the pharmacy internship marks a
// five-option question the same way (arrêté of 12 April 2012, article 4).
import { grade, normaliseText } from './quiz';
import type { Response } from './quiz';

export const ITEM_TYPES = ['qru', 'qrm', 'qrp', 'qrp-longue', 'zone', 'qroc', 'calcul', 'redaction'] as const;
export type ItemType = (typeof ITEM_TYPES)[number];

/** An option that decides alone: leaving out a required one, or ticking a forbidden one, gives 0. */
export type OptionMark = 'indispensable' | 'inacceptable';

export interface ExamOption {
  text: string;
  correct: boolean;
  mark?: OptionMark;
}

export interface Criterion {
  text: string;
  points: number;
}

export interface ExamItem {
  id: string;
  type: ItemType;
  stem: string;
  points: number;
  options?: ExamOption[];
  /** Expected answer of "qroc" and "calcul". */
  answer?: string;
  /** Other exact answers of "qroc". */
  accept?: string[];
  /** Acceptable but inexact answers of "qroc": half the points. */
  partial?: string[];
  /** What a marker looks for in a written answer; the reader ticks what is there. */
  criteria?: Criterion[];
  /** A written answer that would get every point. */
  model?: string;
  explanation: string;
  sources: string[];
}

/** Points kept for 0, 1 and 2 discordances; more gives nothing. */
export const DISCORDANCE_SHARE: readonly number[] = [1, 0.5, 0.2];

const CHOICES: ReadonlySet<ItemType> = new Set(['qru', 'qrm', 'qrp', 'qrp-longue', 'zone']);
const COUNTED: ReadonlySet<ItemType> = new Set(['qrp', 'qrp-longue', 'zone']);

export function isChoice(type: ItemType): boolean {
  return CHOICES.has(type);
}

/** How many options the reader may tick: 1, the announced number, or no limit (null). */
export function tickLimit(item: Pick<ExamItem, 'type' | 'options'>): number | null {
  if (item.type === 'qru') return 1;
  return COUNTED.has(item.type) ? correctCount(item) : null;
}

function correctCount(item: Pick<ExamItem, 'options'>): number {
  return (item.options ?? []).filter((option) => option.correct).length;
}

function choiceShare(item: ExamItem, selected: readonly number[]): number {
  const options = item.options ?? [];
  const ticked = new Set(selected);
  const eliminated = options.some(
    (option, i) =>
      (option.mark === 'indispensable' && !ticked.has(i)) || (option.mark === 'inacceptable' && ticked.has(i)),
  );
  if (eliminated) return 0;
  const discordances = options.filter((option, i) => option.correct !== ticked.has(i)).length;
  if (item.type === 'qru') return discordances === 0 ? 1 : 0;
  if (item.type === 'qrm') return DISCORDANCE_SHARE[discordances] ?? 0;
  const expected = correctCount(item);
  // The page stops the reader at the announced number; more than that is not an answer.
  if (ticked.size > expected) return 0;
  return options.filter((option, i) => option.correct && ticked.has(i)).length / expected;
}

function shortAnswerShare(item: ExamItem, text: string): number {
  const matches = (expected: string): boolean => grade({ ...asQuestion(item), answer: expected }, { text });
  if ([item.answer ?? '', ...(item.accept ?? [])].some(matches)) return 1;
  return (item.partial ?? []).some(matches) ? 0.5 : 0;
}

function asQuestion(item: ExamItem) {
  return {
    id: item.id,
    type: item.type === 'calcul' ? ('calcul' as const) : ('qroc' as const),
    tracks: ['all'],
    stem: item.stem,
    explanation: item.explanation,
    sources: item.sources,
  };
}

/** Points earned on an item. For a written answer, `selected` holds the criteria found in it. */
export function mark(item: ExamItem, response: Response): number {
  const selected = response.selected ?? [];
  if (isChoice(item.type)) return selected.length === 0 ? 0 : item.points * choiceShare(item, selected);
  if (item.type === 'redaction') {
    const criteria = item.criteria ?? [];
    const total = criteria.reduce((sum, c) => sum + c.points, 0);
    const found = criteria.reduce((sum, c, i) => sum + (selected.includes(i) ? c.points : 0), 0);
    return total === 0 ? 0 : (item.points * found) / total;
  }
  const text = response.text ?? '';
  if (normaliseText(text) === '') return 0;
  if (item.type === 'calcul') {
    return grade({ ...asQuestion(item), answer: item.answer ?? '' }, { text }) ? item.points : 0;
  }
  return item.points * shortAnswerShare(item, text);
}

export interface ExamScore {
  points: number;
  total: number;
  /** The same score on 20, the usual French scale. */
  outOf20: number;
}

export function examScore(items: readonly ExamItem[], responses: ReadonlyMap<string, Response>): ExamScore {
  const total = items.reduce((sum, item) => sum + item.points, 0);
  const points = items.reduce((sum, item) => sum + mark(item, responses.get(item.id) ?? {}), 0);
  return { points, total, outOf20: total === 0 ? 0 : (points / total) * 20 };
}

/** "mm:ss" left, or past the end with a leading "+". */
export function clock(secondsLeft: number): string {
  const seconds = Math.abs(Math.trunc(secondsLeft));
  const pad = (n: number): string => String(n).padStart(2, '0');
  return `${secondsLeft < 0 ? '+' : ''}${pad(Math.floor(seconds / 60))}:${pad(seconds % 60)}`;
}
