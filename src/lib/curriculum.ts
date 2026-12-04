// Reads the curriculum map and lists every id a lesson may reference.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parse } from 'yaml';

export interface CurriculumEntry {
  id?: string;
  n?: number;
  title?: string;
  code?: string;
  [key: string]: unknown;
}

export interface Framework extends CurriculumEntry {
  id: string;
  label: string;
  text?: string;
  source?: string;
  status?: 'P' | 'S' | 'U';
  cohorts?: string;
}

export interface Track {
  id: string;
  label: string;
  frameworks: Framework[];
}

export interface Curriculum {
  meta: { shared_core: CurriculumEntry[]; [key: string]: unknown };
  tracks: Track[];
}

const CURRICULUM_PATH = join('curriculum', 'curriculum.yaml');

export function loadCurriculum(root: string = process.cwd()): Curriculum {
  const file = join(root, CURRICULUM_PATH);
  const data: unknown = parse(readFileSync(file, 'utf8'));
  if (!isCurriculum(data)) {
    throw new Error(`${file} must contain "meta.shared_core" and a "tracks" list`);
  }
  return data;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isCurriculum(value: unknown): value is Curriculum {
  return (
    isRecord(value) &&
    Array.isArray(value.tracks) &&
    isRecord(value.meta) &&
    Array.isArray(value.meta.shared_core)
  );
}

/**
 * Walks a framework and returns its ids:
 * - an object with a string `id` gives that id;
 * - an object with a number `n` gives `framework:n`, or `framework:sdd-n` under `sdd`.
 * Plain strings (references to other ids, free text) give nothing.
 */
function idsUnder(value: unknown, frameworkId: string, inSdd: boolean): string[] {
  if (Array.isArray(value)) {
    return value.flatMap((v) => idsUnder(v, frameworkId, inSdd));
  }
  if (!isRecord(value)) return [];
  const own: string[] = [];
  if (typeof value.id === 'string') own.push(value.id);
  if (typeof value.n === 'number') {
    own.push(`${frameworkId}:${inSdd ? 'sdd-' : ''}${value.n}`);
  }
  const nested = Object.entries(value).flatMap(([key, child]) =>
    idsUnder(child, frameworkId, inSdd || key === 'sdd'),
  );
  return [...own, ...nested];
}

export function collectIds(curriculum: Curriculum): Set<string> {
  const core = curriculum.meta.shared_core.flatMap((e) => (typeof e.id === 'string' ? [e.id] : []));
  const tracks = curriculum.tracks.flatMap((track) => [
    track.id,
    ...track.frameworks.flatMap((fw) => idsUnder(fw, fw.id, false)),
  ]);
  return new Set([...core, ...tracks]);
}

export function unknownRefs(refs: readonly string[], ids: ReadonlySet<string>): string[] {
  return refs.filter((ref) => !ids.has(ref));
}

export interface FrameworkEntry {
  id: string;
  code?: string;
  title: string;
}

const ENTRY_LISTS = ['units', 'themes', 'items_core', 'items', 'tables', 'lists'] as const;

function entriesIn(list: unknown, frameworkId: string, inSdd: boolean): FrameworkEntry[] {
  if (!Array.isArray(list)) return [];
  return list.flatMap((e): FrameworkEntry[] => {
    if (!isRecord(e) || typeof e.title !== 'string') return [];
    if (typeof e.id === 'string') {
      return [{ id: e.id, code: typeof e.code === 'string' ? e.code : undefined, title: e.title }];
    }
    if (typeof e.n === 'number') {
      const id = `${frameworkId}:${inSdd ? 'sdd-' : ''}${e.n}`;
      return [{ id, code: inSdd ? `SDD ${e.n}` : `${e.n}`, title: e.title }];
    }
    return [];
  });
}

/** The codes and themes of a framework that a lesson can be filed under. */
export function frameworkEntries(fw: Framework): FrameworkEntry[] {
  const main = ENTRY_LISTS.flatMap((key) => entriesIn(fw[key], fw.id, false));
  const sdd = isRecord(fw.sdd) ? entriesIn(fw.sdd.list, fw.id, true) : [];
  return [...main, ...sdd];
}
