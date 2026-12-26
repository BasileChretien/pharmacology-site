// The rules of the lesson search: how words are compared, and which lessons use them.
import type { WordIndex } from './lesson-text';
import { searchable } from './parcours';

const SMALL_WORDS = new Set(
  'a au aux avec ce ces d dans de des du en est et l la le les ma mes mon ou par pour qu que qui sa ses son sur un une y'.split(
    ' ',
  ),
);
/** The word list holds no shorter word: "K" or "2" is looked for in the titles only. */
const SHORTEST_IN_TEXT = 3;
/** Up to this length a term keeps its final "s", and is not looked for inside words: "AINS" is not in "mains". */
const SHORT = 4;

/** The words of a text, without accents or case. */
export function wordsOf(text: string): string[] {
  return searchable(text).match(/[\p{L}\p{N}]+/gu) ?? [];
}

/** What to look for: no small words, unless there is nothing else, and no plural. */
export function queryTerms(query: string): string[] {
  const words = wordsOf(query);
  const kept = words.filter((word) => !SMALL_WORDS.has(word));
  return (kept.length > 0 ? kept : words).map((word) => (word.length > SHORT ? word.replace(/s$/, '') : word));
}

function isTerm(word: string, term: string): boolean {
  return word === term || word === `${term}s`;
}

/**
 * True when every term is in the text, already made `searchable`: a long term anywhere, one of four
 * letters at the start of a word ("bêta-bloquants" finds "bêtabloquants"), a shorter one as a whole word.
 */
export function matchesAll(text: string, terms: readonly string[]): boolean {
  const words = wordsOf(text);
  return terms.every((term) => {
    if (term.length > SHORT) return text.includes(term);
    return words.some((word) => (term.length === SHORT ? word.startsWith(term) : isTerm(word, term)));
  });
}

/** True when the text of the lessons can be searched for these terms. */
export function searchesText(terms: readonly string[]): boolean {
  return terms.some((term) => term.length >= SHORTEST_IN_TEXT);
}

/**
 * The lessons whose text uses every term, as a word or its start; the one that uses them most comes first.
 * Several terms are multiplied, so that a common word does not hide the rare one.
 */
export function lessonsUsing({ slugs, words }: WordIndex, terms: readonly string[]): string[] {
  if (!searchesText(terms)) return [];
  const entries = Object.entries(words);
  const perTerm = terms
    .filter((term) => term.length >= SHORTEST_IN_TEXT)
    .map((term) => {
      // A short word that exists is taken as it is: "AINS" is not the start of "ainsi".
      const whole = term.length <= SHORT && Object.hasOwn(words, term);
      const uses = new Map<number, number>();
      for (const [word, pairs] of entries) {
        if (!(whole ? isTerm(word, term) : word.startsWith(term))) continue;
        for (let i = 0; i < pairs.length; i += 2) uses.set(pairs[i]!, (uses.get(pairs[i]!) ?? 0) + pairs[i + 1]!);
      }
      return uses;
    });
  return slugs
    .map((slug, place) => ({ slug, uses: perTerm.map((uses) => uses.get(place) ?? 0) }))
    .filter(({ uses }) => uses.every((n) => n > 0))
    .map(({ slug, uses }) => ({ slug, total: uses.reduce((product, n) => product * n, 1) }))
    .sort((a, b) => b.total - a.total)
    .map(({ slug }) => slug);
}
