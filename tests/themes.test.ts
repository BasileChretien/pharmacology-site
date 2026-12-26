import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { groupByTheme, loadThemes, neighbours } from '../src/lib/themes';

const MODEL = 'demo-format';
const slugs = readdirSync(join(process.cwd(), 'content', 'lessons'), { withFileTypes: true })
  .filter((entry) => entry.isDirectory() && entry.name !== MODEL)
  .map((entry) => entry.name);

describe('the themes file', () => {
  const themes = loadThemes();

  it('gives each lesson exactly one place', () => {
    expect(themes.flatMap((theme) => theme.lessons).sort()).toEqual([...slugs].sort());
  });

  it('names each theme once', () => {
    expect(new Set(themes.map(({ id }) => id)).size).toBe(themes.length);
  });
});

describe('reading order', () => {
  const themes = [
    { id: 'a', title: 'A', lessons: ['un', 'deux'] },
    { id: 'b', title: 'B', lessons: ['cache'] },
    { id: 'c', title: 'C', lessons: ['trois'] },
  ];
  const groups = groupByTheme(
    ['trois', 'libre', 'deux', 'un'].map((slug) => ({ slug })),
    themes,
  );

  it('follows the file, leaves out empty themes and puts the rest last', () => {
    expect(groups.map(({ id, lessons }) => [id, ...lessons.map(({ slug }) => slug)])).toEqual([
      ['a', 'un', 'deux'],
      ['c', 'trois'],
      ['autres', 'libre'],
    ]);
  });

  it('goes on to the next theme, and stops at both ends', () => {
    expect(neighbours(groups, 'deux')).toEqual({
      theme: { id: 'a', title: 'A' },
      previous: { slug: 'un' },
      next: { slug: 'trois' },
    });
    expect(neighbours(groups, 'un')?.previous).toBeUndefined();
    expect(neighbours(groups, 'libre')?.next).toBeUndefined();
    expect(neighbours(groups, 'absent')).toBeNull();
  });
});
