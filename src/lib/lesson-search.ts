// The rules of the lesson search: how words are compared, and which lessons use them.
import type { WordIndex } from './lesson-text';
import { searchable } from './parcours';

/** Words that say nothing of the subject, written as `searchable` leaves them. */
const SMALL_WORDS = new Set(
  [
    'a au aux avec ce ces cet cette chez ci d dans de des du en entre et l la le les leur leurs mais ni ou par pour',
    'sans sous sur un une y c est sont etre avoir ai as ont ete fait faire faut on',
    'suis soit peut peux puis peuvent dois doit doivent jusqu cela ca',
    'j je tu il elle ils elles nous vous me m te t se s lui moi mon ma mes ton ta tes son sa ses notre nos votre vos',
    'qu que quel quelle quelles quels qui quoi quand comment pourquoi combien si ne n pas plus tres',
  ].flatMap((line) => line.split(' ')),
);
/**
 * Beside a longer word, a shorter one never rules a lesson out: "à", "2", a dose, or the "co" of "co-trimoxazole". So
 * "vitamine K" also finds the other vitamins. The word list holds none of them.
 */
const SHORTEST = 3;
/** Up to this length a term keeps its final "s", and is not looked for inside words: "AINS" is not in "mains". */
const SHORT = 4;

/** The words of a text, without accents or case. */
export function wordsOf(text: string): string[] {
  return searchable(text).match(/[\p{L}\p{N}]+/gu) ?? [];
}

/**
 * One thing to look for: the ways to write it, each a list of words that must all be there.
 * "bêta-bloquants" is "betabloquant", or "beta" with "bloquant".
 */
export type Term = readonly (readonly string[])[];

/** What to look for: no small or short words, unless there is nothing else, and no plural. */
export function queryTerms(query: string): Term[] {
  const chunks = (searchable(query).match(/[\p{L}\p{N}]+(?:[-‐‑][\p{L}\p{N}]+)*/gu) ?? []).map(wordsOf);
  const telling = (word: string): boolean => !SMALL_WORDS.has(word);
  const long = (word: string): boolean => telling(word) && word.length >= SHORTEST;
  const keep = (wanted: (word: string) => boolean): Term[] =>
    chunks.flatMap((words) => {
      const kept = words.filter(wanted);
      if (kept.length === 0) return [];
      return [words.length > 1 ? [[words.join('')], kept] : [kept]].map((ways) => ways.map((way) => way.map(singular)));
    });
  return [keep(long), keep(telling), keep(() => true)].find((terms) => terms.length > 0) ?? [];
}

function singular(word: string): string {
  return word.length > SHORT ? word.replace(/s$/, '') : word;
}

function isWord(word: string, wanted: string): boolean {
  return word === wanted || word === `${wanted}s`;
}

/**
 * True when every term is in the text, already made `searchable`: a long word anywhere, one of four
 * letters at the start of a word, a shorter one as a whole word.
 */
export function matchesAll(text: string, terms: readonly Term[]): boolean {
  const words = wordsOf(text);
  const holds = (wanted: string): boolean => {
    if (wanted.length > SHORT) return text.includes(wanted);
    return words.some((word) => (wanted.length === SHORT ? word.startsWith(wanted) : isWord(word, wanted)));
  };
  return terms.every((ways) => ways.some((way) => way.every(holds)));
}

/** True when the text of the lessons can be searched for these terms. */
export function searchesText(terms: readonly Term[]): boolean {
  return terms.length > 0 && terms.flat(2).every((word) => word.length >= SHORTEST);
}

/** How often each lesson, by its place in the index, uses a word. */
function usesOf(words: WordIndex['words'], wanted: string): Map<number, number> {
  const entries = Object.entries(words);
  const starting = entries.filter(([word]) => word.startsWith(wanted));
  const found =
    wanted.length <= SHORT
      ? // A short word that exists is taken as it is: "AINS" is not the start of "ainsi".
        Object.hasOwn(words, wanted)
        ? starting.filter(([word]) => isWord(word, wanted))
        : starting
      : // A long one that starts no word is looked for inside: "coagulant" in "anticoagulant".
        starting.length > 0
        ? starting
        : entries.filter(([word]) => word.includes(wanted));
  const uses = new Map<number, number>();
  for (const [, pairs] of found) {
    for (let i = 0; i < pairs.length; i += 2) uses.set(pairs[i]!, (uses.get(pairs[i]!) ?? 0) + pairs[i + 1]!);
  }
  return uses;
}

/**
 * The lessons whose text uses every term; the one that uses them most comes first. The ways to write a
 * term are added up. Several terms are multiplied, so that a common word does not hide the rare one.
 */
export function lessonsUsing({ slugs, words }: WordIndex, terms: readonly Term[]): string[] {
  if (!searchesText(terms)) return [];
  const counted = terms.map((ways) => ways.map((way) => way.map((word) => usesOf(words, word))));
  const uses = (ways: readonly Map<number, number>[][], place: number): number =>
    ways.reduce((sum, way) => sum + Math.min(...way.map((word) => word.get(place) ?? 0)), 0);
  return slugs
    .map((slug, place) => ({ slug, total: counted.reduce((product, ways) => product * uses(ways, place), 1) }))
    .filter(({ total }) => total > 0)
    .sort((a, b) => b.total - a.total)
    .map(({ slug }) => slug);
}
