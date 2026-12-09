// Every pictogram file draws inside the same <svg> of Scene.astro, picked by name: a name
// listed in two files would draw two pictures on top of each other.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const folder = join(process.cwd(), 'src', 'components');
const files = readdirSync(folder).filter((file) => /^Scene.*\.astro$/.test(file));

/** The names in each `…SCENES = [ … ] as const` list of a file. */
function sceneNames(source: string): string[] {
  const lists = [...source.matchAll(/SCENES\s*=\s*\[([\s\S]*?)\]\s*as const/g)].map((m) => m[1]!);
  return lists.flatMap((list) => [...list.matchAll(/'([^']+)'/g)].map((m) => m[1]!));
}

describe('pictogram names', () => {
  const owners = new Map<string, string[]>();
  for (const file of files) {
    for (const name of sceneNames(readFileSync(join(folder, file), 'utf8'))) {
      owners.set(name, [...(owners.get(name) ?? []), file]);
    }
  }

  it('finds the pictogram files and their lists', () => {
    expect(files).toContain('Scene.astro');
    expect(files.length).toBeGreaterThan(1);
    expect(owners.size).toBeGreaterThan(0);
  });

  it('gives each name to one file, once', () => {
    const repeated = [...owners].filter(([, where]) => where.length > 1).map(([name, where]) => `${name}: ${where.join(', ')}`);
    expect(repeated).toEqual([]);
  });
});
