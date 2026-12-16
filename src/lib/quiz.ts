// Grading of practice questions. Runs in the browser, and in tests without one.
import type { Question } from './schemas';
import { arabicNumerals, dropArticle } from './short-answer';

/** What the reader gave: ticked options for choices, typed text otherwise. */
export interface Response {
  selected?: readonly number[];
  text?: string;
}

const TYPOGRAPHIC_MINUS = String.fromCharCode(0x2212);
const PLAIN_NUMBER = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/;

function tidyNumber(text: string): string {
  return text.replace(/\s/g, '').replace(TYPOGRAPHIC_MINUS, '-').replace(',', '.');
}

/**
 * Reads "6,9", "6.9", "1 250", "+5" or "-5". Returns null for anything else, including a
 * number followed by a unit: a unit cannot be checked, so it is never taken as part of
 * a right answer. The page asks the reader to type the number alone instead.
 */
export function parseNumber(text: string): number | null {
  const cleaned = tidyNumber(text);
  return PLAIN_NUMBER.test(cleaned) ? Number(cleaned) : null;
}

/**
 * Letters that would otherwise be compared as they are: ligatures, and the Greek alphabet,
 * which a reader may type as a letter or as its name.
 */
const SPELLED_OUT: Record<string, string> = {
  œ: 'oe',
  æ: 'ae',
  ß: 'ss',
  α: 'alpha',
  β: 'beta',
  γ: 'gamma',
  δ: 'delta',
  ε: 'epsilon',
  ζ: 'zeta',
  η: 'eta',
  θ: 'theta',
  ι: 'iota',
  κ: 'kappa',
  λ: 'lambda',
  μ: 'mu',
  µ: 'mu',
  ν: 'nu',
  ξ: 'xi',
  ο: 'omicron',
  π: 'pi',
  ρ: 'rho',
  σ: 'sigma',
  ς: 'sigma',
  τ: 'tau',
  υ: 'upsilon',
  φ: 'phi',
  χ: 'chi',
  ψ: 'psi',
  ω: 'omega',
};

/** Lower case and no accents, with ligatures and Greek letters spelled out. */
function fold(text: string): string {
  return (
    text
      .toLowerCase()
      // Accents go first, so that an accented Greek letter is spelled out like a plain one.
      .normalize('NFD')
      .replace(/\p{Diacritic}/gu, '')
      .replace(/./gu, (letter) => SPELLED_OUT[letter] ?? letter)
  );
}

/** Lower case, no accents, no punctuation, single spaces; ligatures and Greek spelled out. */
export function normaliseText(text: string): string {
  return fold(text)
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

const SEPARATORS = /[^\p{L}\p{N}]+/gu;
const DIGIT = /\d/;

/** What stands between two digits: a decimal mark, a range dash, or anything else. */
function betweenDigits(separator: string): string {
  const mark = separator.trim();
  if (mark === ',' || mark === '.') return ',';
  if (mark === TYPOGRAPHIC_MINUS || /^\p{Pd}$/u.test(mark)) return '-';
  return ' ';
}

/**
 * What two short answers are compared on, once a leading article is dropped: letters and
 * digits only, so that "α1-bloquant", "alpha1 bloquant" and "alpha-1 bloquant" are one
 * answer. Between two digits the separator is kept, by kind: "1,5", "1-5", "1 5" and "15"
 * are four different answers.
 */
function comparable(text: string): string {
  return fold(dropArticle(text)).replace(SEPARATORS, (separator: string, offset: number, whole: string) => {
    const before = whole[offset - 1] ?? '';
    const after = whole[offset + separator.length] ?? '';
    return DIGIT.test(before) && DIGIT.test(after) ? betweenDigits(separator) : '';
  });
}

function decimalsOf(text: string): number {
  const cleaned = tidyNumber(text);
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

/** As written, or with every number in Arabic numerals: "facteur VII" and "facteur 7". */
function textMatches(expected: string, given: string): boolean {
  if (comparable(given) === '') return false;
  return (
    comparable(given) === comparable(expected) ||
    comparable(arabicNumerals(given)) === comparable(arabicNumerals(expected))
  );
}

export function grade(question: Question, response: Response): boolean {
  switch (question.type) {
    case 'qru':
    case 'qrm':
      return choiceMatches(question, response.selected ?? []);
    case 'calcul':
      return numberMatches(question.answer ?? '', response.text ?? '');
    case 'qroc':
      return textMatches(question.answer ?? '', response.text ?? '');
  }
}

/**
 * True when a calculation was answered with something that is not a plain number, such as
 * "50 L" or "sept". The page then asks again instead of grading.
 */
export function isUnreadableNumber(question: Question, response: Response): boolean {
  const text = (response.text ?? '').trim();
  return question.type === 'calcul' && text !== '' && parseNumber(text) === null;
}

/** True when the reader has not answered yet: nothing ticked, nothing typed. */
export function isEmpty(response: Response): boolean {
  return (response.selected ?? []).length === 0 && (response.text ?? '').trim() === '';
}

export function score(results: readonly boolean[]): { correct: number; answered: number } {
  return { correct: results.filter(Boolean).length, answered: results.length };
}

/** The line above the questions: how many there are, and for whom when a track is chosen. */
export function countLabel(count: number, forTrack: boolean): string {
  const questions = count === 0 ? 'Aucune question' : `${count} question${count > 1 ? 's' : ''}`;
  return forTrack ? `${questions} pour votre filière` : questions;
}
