// The feature map (docs/features.yaml) must stay true to the code.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { drawFeatures } from '../scripts/draw-features.mjs';

type Feature = {
  id: string;
  says: string;
  stage: string;
  status: 'works' | 'partial' | 'planned';
  routes?: string[];
  files?: string[];
  tests?: string[];
};

const root = process.cwd();
const source = readFileSync(join(root, 'docs', 'features.yaml'), 'utf8');
const features: Feature[] = parse(source).features;

function routesOnDisk(dir = join(root, 'src', 'pages'), prefix = ''): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    if (e.isDirectory()) return routesOnDisk(join(dir, e.name), `${prefix}/${e.name}`);
    const name = e.name.replace(/\.(astro|ts)$/, '');
    return [name === 'index' ? `${prefix}/` : `${prefix}/${name}/`];
  });
}

describe('feature map', () => {
  it('has unique ids and a plain sentence for each feature', () => {
    expect(new Set(features.map((f) => f.id)).size).toBe(features.length);
    for (const f of features) expect(f.says.length).toBeGreaterThan(10);
  });

  it('covers every route the site exposes', () => {
    const mapped = new Set(features.flatMap((f) => f.routes ?? []));
    expect(routesOnDisk().filter((r) => !mapped.has(r))).toEqual([]);
  });

  it('names only routes, files and tests that exist', () => {
    const routes = new Set(routesOnDisk());
    for (const f of features) {
      for (const r of f.routes ?? []) expect(routes.has(r), `${f.id}: ${r}`).toBe(true);
      for (const p of [...(f.files ?? []), ...(f.tests ?? [])]) {
        expect(existsSync(join(root, p)), `${f.id}: ${p}`).toBe(true);
      }
    }
  });

  it('proves every working feature with at least one test', () => {
    for (const f of features.filter((x) => x.status === 'works')) {
      expect(f.tests?.length ?? 0, f.id).toBeGreaterThan(0);
    }
  });

  it('has an up-to-date picture', () => {
    const committed = readFileSync(join(root, 'docs', 'features.svg'), 'utf8');
    expect(committed.replace(/\r\n/g, '\n')).toBe(drawFeatures(features));
  });
});
