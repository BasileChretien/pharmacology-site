import { describe, expect, it } from 'vitest';
import { collectIds, loadCurriculum, unknownRefs } from '../src/lib/curriculum';

const sample = {
  meta: { shared_core: [{ id: 'core-pk', title: 'PK' }] },
  tracks: [
    {
      id: 'medecine',
      label: 'Médecine',
      frameworks: [
        {
          id: 'med-r2c',
          label: 'R2C',
          items_core: [{ n: 330, title: 'Classes' }],
          items_related: [{ n: 135, title: 'Antalgiques' }],
          sdd: { list: [{ n: 248, title: 'Anticoagulant' }], related: [{ n: 258, title: 'Douleur' }] },
          units: [{ id: 'med-unit', title: 'Unit' }],
          themes: ['core-pk'],
        },
      ],
    },
  ],
};

describe('collectIds', () => {
  const ids = collectIds(sample);

  it('collects shared core, track, framework and unit ids', () => {
    for (const id of ['core-pk', 'medecine', 'med-r2c', 'med-unit']) {
      expect(ids.has(id)).toBe(true);
    }
  });

  it('builds item ids as framework:number', () => {
    expect(ids.has('med-r2c:330')).toBe(true);
    expect(ids.has('med-r2c:135')).toBe(true);
  });

  it('builds situation ids as framework:sdd-number', () => {
    expect(ids.has('med-r2c:sdd-248')).toBe(true);
    expect(ids.has('med-r2c:sdd-258')).toBe(true);
  });

  it('does not treat a string reference as a new id', () => {
    expect(ids.size).toBe(8);
  });
});

describe('unknownRefs', () => {
  it('returns the references missing from the map', () => {
    const ids = collectIds(sample);
    expect(unknownRefs(['core-pk', 'med-r2c:999', 'nope'], ids)).toEqual(['med-r2c:999', 'nope']);
  });
});

describe('the real curriculum map', () => {
  const ids = collectIds(loadCurriculum());

  it('has the six tracks', () => {
    for (const id of ['medecine', 'pharmacie', 'infirmier', 'maieutique', 'odontologie', 'reeducation']) {
      expect(ids.has(id)).toBe(true);
    }
  });

  it('exposes verified codes', () => {
    for (const id of ['med-r2c:330', 'med-r2c:sdd-348', 'pha-internat:59', 'ide-b3', 'mai-rx-femmes']) {
      expect(ids.has(id)).toBe(true);
    }
  });
});

describe('frameworkEntries', () => {
  it('lists the codes and themes a lesson can be filed under', async () => {
    const { frameworkEntries } = await import('../src/lib/curriculum');
    const entries = frameworkEntries(sample.tracks[0].frameworks[0]);
    expect(entries).toEqual([
      { id: 'med-unit', code: undefined, title: 'Unit' },
      { id: 'med-r2c:330', code: '330', title: 'Classes' },
      { id: 'med-r2c:sdd-248', code: 'SDD 248', title: 'Anticoagulant' },
    ]);
  });
});
