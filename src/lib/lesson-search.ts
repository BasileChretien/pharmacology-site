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

/** What to look for: no small or short words, unless there is nothing else, and no plural. */
export function queryTerms(query: string): string[] {
  const words = wordsOf(query);
  const telling = words.filter((word) => !SMALL_WORDS.has(word));
  const long = telling.filter((word) => word.length >= SHORTEST);
  const kept = [long, telling, words].find((list) => list.length > 0) ?? [];
  return kept.map((word) => (word.length > SHORT ? word.replace(/s$/, '') : word));
}

/** The two ways to read a query: as typed, and with its hyphens closed up ("bêta-bloquants", "bêtabloquants"). */
export function queryReadings(query: string): string[][] {
  const typed = queryTerms(query);
  const joined = queryTerms(query.replace(/(?<=\p{L})[-‐‑](?=\p{L})/gu, ''));
  return typed.join(' ') === joined.join(' ') ? [typed] : [joined, typed];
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
  return terms.length > 0 && terms.every((term) => term.length >= SHORTEST);
}

/**
 * The lessons whose text uses every term, as a word or its start; the one that uses them most comes first.
 * Several terms are multiplied, so that a common word does not hide the rare one.
 */
export function lessonsUsing({ slugs, words }: WordIndex, terms: readonly string[]): string[] {
  if (!searchesText(terms)) return [];
  const entries = Object.entries(words);
  const perTerm = terms.map((term) => {
    // A short word that exists is taken as it is: "AINS" is not the start of "ainsi".
    const whole = term.length <= SHORT && Object.hasOwn(words, term);
    const found = entries.filter(([word]) => (whole ? isTerm(word, term) : word.startsWith(term)));
    const uses = new Map<number, number>();
    for (const [, pairs] of found) {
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
