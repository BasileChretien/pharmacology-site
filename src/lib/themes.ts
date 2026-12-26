// The lessons by theme and in reading order, from curriculum/themes.yaml.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parse } from 'yaml';
import { z } from 'zod';

const slugId = z.string().regex(/^[a-z0-9-]+$/);
const themesSchema = z.object({
  themes: z.array(z.object({ id: slugId, title: z.string().min(1), lessons: z.array(slugId).min(1) })).min(1),
});

export type Theme = z.infer<typeof themesSchema>['themes'][number];

export interface ThemeGroup<T> {
  id: string;
  title: string;
  lessons: T[];
}

export function loadThemes(root: string = process.cwd()): Theme[] {
  return themesSchema.parse(parse(readFileSync(join(root, 'curriculum', 'themes.yaml'), 'utf8'))).themes;
}

/** The given lessons under their themes, in order. Empty themes are left out; a lesson with no theme comes last. */
export function groupByTheme<T extends { slug: string }>(
  lessons: readonly T[],
  themes: readonly Theme[],
): ThemeGroup<T>[] {
  const bySlug = new Map(lessons.map((lesson) => [lesson.slug, lesson]));
  const placed = new Set(themes.flatMap((theme) => theme.lessons));
  return [
    ...themes.map(({ id, title, lessons: slugs }) => ({
      id,
      title,
      lessons: slugs.flatMap((slug) => bySlug.get(slug) ?? []),
    })),
    { id: 'autres', title: 'Autres leçons', lessons: lessons.filter(({ slug }) => !placed.has(slug)) },
  ].filter((group) => group.lessons.length > 0);
}

export interface Neighbours<T> {
  theme: { id: string; title: string };
  previous?: T;
  next?: T;
}

/** What to read before and after a lesson, going on to the next theme at the end of one. */
export function neighbours<T extends { slug: string }>(
  groups: readonly ThemeGroup<T>[],
  slug: string,
): Neighbours<T> | null {
  const line = groups.flatMap((group) => group.lessons.map((lesson) => ({ lesson, group })));
  const at = line.findIndex(({ lesson }) => lesson.slug === slug);
  const here = line[at];
  if (!here) return null;
  return {
    theme: { id: here.group.id, title: here.group.title },
    previous: line[at - 1]?.lesson,
    next: line[at + 1]?.lesson,
  };
}
