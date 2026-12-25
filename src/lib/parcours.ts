// A shared parcours: an ordered selection of lessons, with a name and maybe an exam date, held
// entirely in a link. It sits after the # of the address, which browsers do not send to the server.
import { localDay } from './exam';

export interface Parcours {
  name: string;
  /** Lesson slugs, in the order to study them. */
  lessons: string[];
  /** The exam day as YYYY-MM-DD, or null when the author gave none. */
  date: string | null;
}

export interface ReadParcours extends Parcours {
  /** Lessons the link announces that the site does not have, or that a cut link lost. */
  missing: number;
}

export const NAME_MAX = 80;
/** Above this length some messaging tools cut a link. */
export const LONG_LINK = 2000;

/** One line of plain text: no control or invisible formatting character, no run of spaces. */
export function cleanName(name: string): string {
  const line = name.replace(/\s+/g, ' ').replace(/[\p{Cc}\p{Cf}]/gu, '');
  return [...line.trim()].slice(0, NAME_MAX).join('').trim();
}

/** The part of the link after the #. The lessons come last, and their number first: a cut link shows. */
export function writeParcours({ name, lessons, date }: Parcours): string {
  const params = new URLSearchParams({ n: String(lessons.length) });
  if (cleanName(name)) params.set('nom', cleanName(name));
  if (date !== null) params.set('date', date);
  params.set('lecons', lessons.join('.'));
  return params.toString();
}

/** Reads what follows the #. Null when it holds no parcours at all. */
export function readParcours(hash: string, known: ReadonlySet<string>): ReadParcours | null {
  const params = new URLSearchParams(hash.replace(/^#/, ''));
  const written = params.get('lecons');
  if (written === null) return null;
  const asked = [...new Set(written.split('.').filter((slug) => slug !== ''))];
  const lessons = asked.filter((slug) => known.has(slug));
  const announced = /^\d{1,4}$/.test(params.get('n') ?? '') ? Number(params.get('n')) : 0;
  const date = params.get('date');
  return {
    name: cleanName(params.get('nom') ?? ''),
    lessons,
    date: date !== null && localDay(date) !== null ? date : null,
    missing: Math.max(asked.length, announced) - lessons.length,
  };
}

/** Moves one lesson up (-1) or down (1). Returns a new list; the same order at either end. */
export function moveLesson(lessons: readonly string[], slug: string, step: -1 | 1): string[] {
  const from = lessons.indexOf(slug);
  const to = from + step;
  if (from < 0 || to < 0 || to >= lessons.length) return [...lessons];
  const rest = lessons.filter((other) => other !== slug);
  return [...rest.slice(0, to), slug, ...rest.slice(to)];
}

/** Text as the lesson filter compares it: no accent, no case, plain apostrophes. */
export function searchable(text: string): string {
  return text.normalize('NFD').replace(/\p{M}/gu, '').replace(/’/g, "'").toLowerCase();
}
