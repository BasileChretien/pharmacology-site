// Grading of practice questions. Runs in the browser, and in tests without one.
import type { Question } from './schemas';

/** What the reader gave: ticked options for choices, typed text otherwise. */
export interface Response {
  selected?: readonly number[];
  text?: string;
}

/** Reads "6,9", "6.9" or "1 250". Returns null for anything that is not just a number. */
export function parseNumber(text: string): number | null {
  const cleaned = text.replace(/\s/g, '').replace(',', '.');
  if (!/^-?\d+(\.\d+)?$/.test(cleaned)) return null;
  return Number(cleaned);
}

/** Lower case, no accents, no punctuation, single spaces. */
export function normaliseText(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function decimalsOf(text: string): number {
  const cleaned = text.replace(/\s/g, '').replace(',', '.');
  return cleaned.includes('.') ? cleaned.length - cleaned.indexOf('.') - 1 : 0;
}

/** Same rule as the Moodle export: half of the last digit of the expected answer. */
function numberMatches(expected: string, given: string): boolean {
  const target = parseNumber(expected);
  const value = parseNumber(given);
  if (target === null || value === null) return false;
  const decimals = decimalsOf(expected);
  const tolerance = decimals === 0 ? 0 : 0.5 * 10 ** -decimals;
  // A hair of slack absorbs binary rounding, e.g. 6.95 - 6.9.
  return Math.abs(value - target) <= tolerance + 1e-9;
}

function choiceMatches(question: Question, selected: readonly number[]): boolean {
  const correct = (question.options ?? []).flatMap((option, index) => (option.correct ? [index] : []));
  const chosen = new Set(selected);
  return chosen.size === correct.length && correct.every((index) => chosen.has(index));
}

export function grade(question: Question, response: Response): boolean {
  switch (question.type) {
    case 'qru':
    case 'qrm':
      return choiceMatches(question, response.selected ?? []);
    case 'calcul':
      return numberMatches(question.answer ?? '', response.text ?? '');
    case 'qroc':
      return (
        normaliseText(response.text ?? '') !== '' &&
        normaliseText(response.text ?? '') === normaliseText(question.answer ?? '')
      );
  }
}

export function score(results: readonly boolean[]): { correct: number; answered: number } {
  return { correct: results.filter(Boolean).length, answered: results.length };
}
