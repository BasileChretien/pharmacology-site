// What the lessons page and the reading time take from the source of a lesson.
import { wordsOf } from './lesson-search';

const WORDS_PER_MINUTE = 200;
const LINK_TARGET = /\]\([^)]*\)/g;
/** An interactive part: a self-closing component, with its settings. */
const PART =
  /<[A-Z]\w*(?:"[^"]*"|'[^']*'|`[^`]*`|\{(?:[^{}]|\{(?:[^{}]|\{(?:[^{}]|\{[^{}]*\})*\})*\})*\}|[^>"'`{}])*\/>/g;
const TAG = /<\/?[A-Za-z][^>]*>/g;
/** Settings whose value is a code the reader never sees. */
const CODE_SETTING = /\b(?:filieres|kind|mode|scene|variant)(?:=\{?|: *)(["'`])[^"'`]*\1/g;
/** The names of the other settings, which are code and not words of the lesson. */
const SETTING = /<[A-Z]\w*|\b\w+(?==["'{`])|\b\w+(?=: *["'`[{\d])/g;

/** Minutes to read the text alone, at a steady pace. At least one. */
export function readingMinutes(source: string): number {
  const prose = source.replace(LINK_TARGET, ']').replace(PART, ' ').replace(TAG, ' ');
  const words = prose.match(/[\p{L}\p{N}]+/gu)?.length ?? 0;
  return Math.max(1, Math.round(words / WORDS_PER_MINUTE));
}

export interface WordIndex {
  slugs: string[];
  /** For each word, pairs: the place of a lesson in `slugs`, then how often it uses the word. */
  words: Record<string, number[]>;
}

/** Which lessons use which words, the text of their diagrams included. */
export function buildWordIndex(lessons: readonly { slug: string; source: string }[]): WordIndex {
  const words = new Map<string, number[]>();
  lessons.forEach(({ source }, place) => {
    const counts = new Map<string, number>();
    for (const word of wordsOf(source.replace(LINK_TARGET, ']').replace(CODE_SETTING, ' ').replace(SETTING, ' '))) {
      if (word.length >= 3) counts.set(word, (counts.get(word) ?? 0) + 1);
    }
    for (const [word, count] of counts) words.set(word, [...(words.get(word) ?? []), place, count]);
  });
  return { slugs: lessons.map(({ slug }) => slug), words: Object.fromEntries([...words].sort()) };
}
