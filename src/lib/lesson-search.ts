// The rules of the lesson search: how words are compared, and which lessons use them.
import type { WordIndex } from './lesson-text';
import { searchable } from './parcours';

const SMALL_WORDS = new Set([
  'le',
  'la',
  'les',
  'de',
  'des',
  'du',
  'un',
  'une',
  'et',
  'en',
  'au',
  'aux',
  'ou',
  'l',
  'd',
]);
/** Shorter than this, the start of a word is found in too many lessons to help. */
const SHORTEST_IN_TEXT = 3;

/** The words of a text, without accents or case. */
export function wordsOf(text: string): string[] {
  return searchable(text).match(/[\p{L}\p{N}]+/gu) ?? [];
}

/** What to look for: no small words, unless there is nothing else, and no plural. */
export function queryTerms(query: string): string[] {
  const words = wordsOf(query);
  const kept = words.filter((word) => !SMALL_WORDS.has(word));
  return (kept.length > 0 ? kept : words).map((word) => (word.length > 4 ? word.replace(/s$/, '') : word));
}

/** True when every term is somewhere in the text, already made `searchable`. */
export function matchesAll(text: string, terms: readonly string[]): boolean {
  return terms.every((term) => text.includes(term));
}

/** The lessons whose text uses every term, as a word or its start; the one that uses them most comes first.
 * Several terms are multiplied, so that a common word does not hide the rare one. */
export function lessonsUsing({ slugs, words }: WordIndex, terms: readonly string[]): string[] {
  if (terms.length === 0 || terms.some((term) => term.length < SHORTEST_IN_TEXT)) return [];
  const entries = Object.entries(words);
  const perTerm = terms.map((term) => {
    const uses = new Map<number, number>();
    for (const [word, pairs] of entries) {
      if (!word.startsWith(term)) continue;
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
