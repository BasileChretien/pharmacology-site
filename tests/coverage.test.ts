import { describe, expect, it } from 'vitest';
import { tallyLabel, tallySentence, trackCoverage, type LessonRef } from '../src/lib/coverage';
import { loadCurriculum, type Track } from '../src/lib/curriculum';

const core = [
  { id: 'core-pk', title: 'Pharmacocinétique' },
  { id: 'core-pd', title: 'Pharmacodynamie' },
];
const track: Track = {
  id: 'medecine',
  label: 'Médecine',
  frameworks: [
    {
      id: 'med-r2c',
      label: 'R2C',
      items_core: [
        { n: 321, title: 'Bon usage' },
        { n: 330, title: 'Classes' },
      ],
      sdd: { list: [{ n: 248, title: 'Anticoagulant' }] },
    },
    { id: 'med-vide', label: 'Sans entrée' },
  ],
};
const lesson = (slug: string, curriculum: string[], tracks = ['all']): LessonRef => ({
  slug,
  title: `Leçon ${slug}`,
  tracks,
  curriculum,
});

describe('trackCoverage', () => {
  const lessons = [
    lesson('a', ['core-pk', 'med-r2c:330']),
    lesson('b', ['med-r2c:330', 'med-r2c:sdd-248'], ['medecine']),
    lesson('c', ['core-pd', 'med-r2c:321'], ['infirmier']),
  ];
  const result = trackCoverage(track, core, lessons);

  it('keeps the lessons a reader of the track sees', () => {
    expect(result.lessons.map((l) => l.slug)).toEqual(['a', 'b']);
  });

  it('files the lessons under the shared themes', () => {
    expect(result.core.map((e) => [e.id, e.lessons.map((l) => l.slug)])).toEqual([
      ['core-pk', ['a']],
      ['core-pd', []],
    ]);
    expect(result.coreTally).toEqual({ covered: 1, total: 2 });
  });

  it('files them under each entry of a framework and counts the entries with a lesson', () => {
    const [r2c, empty] = result.frameworks;
    expect(r2c?.entries.map((e) => [e.id, e.lessons.map((l) => l.slug)])).toEqual([
      ['med-r2c:321', []],
      ['med-r2c:330', ['a', 'b']],
      ['med-r2c:sdd-248', ['b']],
    ]);
    expect(r2c).toMatchObject({ covered: 2, total: 3 });
    expect(empty).toMatchObject({ covered: 0, total: 0, entries: [] });
  });

  it('adds the frameworks up, an entry with two lessons counting once', () => {
    expect(result.programme).toEqual({ covered: 2, total: 3 });
  });

  it('lets a practice exam cover an entry without counting it as a lesson', () => {
    const exam: LessonRef = { ...lesson('e', ['med-r2c:321'], ['medecine']), exam: true };
    const withExam = trackCoverage(track, core, [...lessons, exam]);
    expect(withExam.lessons.map((l) => l.slug)).toEqual(['a', 'b']);
    expect(withExam.programme).toEqual({ covered: 3, total: 3 });
  });

  it('counts nothing when no lesson is visible', () => {
    const none = trackCoverage(track, core, []);
    expect(none.programme).toEqual({ covered: 0, total: 3 });
    expect(none.coreTally).toEqual({ covered: 0, total: 2 });
  });
});

describe('the real curriculum', () => {
  it('gives every track its shared themes and at least one entry to cover', () => {
    const curriculum = loadCurriculum();
    for (const t of curriculum.tracks) {
      const result = trackCoverage(t, curriculum.meta.shared_core, []);
      expect(result.core, t.id).toHaveLength(curriculum.meta.shared_core.length);
      expect(result.programme.total, t.id).toBeGreaterThan(0);
    }
  });
});

describe('wording', () => {
  it('gives a count and a sentence, singular and plural', () => {
    expect(tallyLabel({ covered: 5, total: 39 })).toBe('5 sur 39');
    expect(tallySentence({ covered: 0, total: 6 })).toBe("Aucune des 6 entrées n'a encore de leçon ni d'épreuve.");
    expect(tallySentence({ covered: 0, total: 1 })).toBe("L'entrée n'a pas encore de leçon ni d'épreuve.");
    expect(tallySentence({ covered: 1, total: 6 })).toBe('1 entrée sur 6 a au moins une leçon ou une épreuve.');
    expect(tallySentence({ covered: 5, total: 39 })).toBe('5 entrées sur 39 ont au moins une leçon ou une épreuve.');
  });
});
