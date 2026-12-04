import { describe, expect, it } from 'vitest';
import {
  exportProgress,
  importProgress,
  loadProgress,
  PROGRESS_KEY,
  saveProgress,
  type KeyValueStore,
} from '../src/lib/progress-store';
import { newProgress, review } from '../src/lib/srs';

const now = new Date('2026-12-04T10:00:00Z');

function memoryStore(initial: Record<string, string> = {}): KeyValueStore & { data: Record<string, string> } {
  const data = { ...initial };
  return {
    data,
    getItem: (key) => data[key] ?? null,
    setItem: (key, value) => {
      data[key] = value;
    },
    removeItem: (key) => {
      delete data[key];
    },
  };
}

const sample = { 'l1/a': review(newProgress(now), 'good', now), 'l1/b': newProgress(now) };

describe('progress store', () => {
  it('returns empty progress when nothing was saved', () => {
    expect(loadProgress(memoryStore())).toEqual({});
  });

  it('gives back what was saved', () => {
    const store = memoryStore();
    saveProgress(store, sample);
    expect(loadProgress(store)).toEqual(sample);
  });

  it('ignores data that is not valid JSON', () => {
    expect(loadProgress(memoryStore({ [PROGRESS_KEY]: '{not json' }))).toEqual({});
  });

  it('ignores data from an unknown version', () => {
    const stored = JSON.stringify({ version: 99, cards: sample });
    expect(loadProgress(memoryStore({ [PROGRESS_KEY]: stored }))).toEqual({});
  });

  it('drops entries that do not look like card progress and keeps the others', () => {
    const stored = JSON.stringify({
      version: 1,
      cards: { ...sample, broken: { dueAt: 'not a date' }, alsoBroken: 3 },
    });
    expect(loadProgress(memoryStore({ [PROGRESS_KEY]: stored }))).toEqual(sample);
  });

  it('does not throw when storage is unavailable', () => {
    const blocked: KeyValueStore = {
      getItem: () => {
        throw new Error('blocked');
      },
      setItem: () => {
        throw new Error('blocked');
      },
      removeItem: () => {
        throw new Error('blocked');
      },
    };
    expect(loadProgress(blocked)).toEqual({});
    expect(saveProgress(blocked, sample)).toBe(false);
  });

  it('reports a successful save', () => {
    expect(saveProgress(memoryStore(), sample)).toBe(true);
  });
});

describe('export and import', () => {
  it('round-trips through the exported text', () => {
    expect(importProgress(exportProgress(sample, now))).toEqual(sample);
  });

  it('records when the export was made', () => {
    expect(JSON.parse(exportProgress(sample, now)).exported).toBe(now.toISOString());
  });

  it('rejects a file that is not a progress export', () => {
    expect(() => importProgress('[1, 2, 3]')).toThrow();
    expect(() => importProgress('nonsense')).toThrow();
  });
});
