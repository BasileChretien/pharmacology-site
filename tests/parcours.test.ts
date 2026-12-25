// The link of a shared parcours: written, read back, and distrusted.
import { describe, expect, it } from 'vitest';
import { cleanName, moveLesson, NAME_MAX, readParcours, searchable, writeParcours } from '../src/lib/parcours';

const known = new Set(['clairance', 'demi-vie', 'heparines']);

describe('the link of a parcours', () => {
  it('gives back the name, the order and the date', () => {
    const parcours = {
      name: 'Pharmacologie DFGSM3 & co, été',
      lessons: ['heparines', 'clairance'],
      date: '2027-01-15',
    };
    expect(readParcours(`#${writeParcours(parcours)}`, known)).toEqual({ ...parcours, missing: 0 });
  });

  it('works without a name or a date', () => {
    const link = writeParcours({ name: ' ', lessons: ['clairance'], date: null });
    expect(link).toBe('n=1&lecons=clairance');
    expect(readParcours(link, known)).toEqual({ name: '', lessons: ['clairance'], date: null, missing: 0 });
  });

  it('is not a parcours when the address holds something else', () => {
    expect(readParcours('', known)).toBeNull();
    expect(readParcours('#contenu', known)).toBeNull();
    expect(readParcours('#access_token=abc', known)).toBeNull();
  });

  it('counts the lessons a cut link lost, the one cut in half included', () => {
    const link = writeParcours({ name: 'Semestre 1', lessons: ['clairance', 'demi-vie', 'heparines'], date: null });
    expect(readParcours(link.slice(0, -4), known)).toMatchObject({ lessons: ['clairance', 'demi-vie'], missing: 1 });
    expect(readParcours(link.slice(0, link.indexOf('.')), known)).toMatchObject({ lessons: ['clairance'], missing: 2 });
  });

  it('leaves out unknown lessons, repeats and an impossible date', () => {
    expect(readParcours('lecons=clairance.clairance.__proto__.inconnue&date=2027-02-31&n=x', known)).toEqual({
      name: '',
      lessons: ['clairance'],
      date: null,
      missing: 2,
    });
  });

  it('keeps a name to one short line, without invisible characters', () => {
    const reversed = String.fromCodePoint(0x202e);
    expect(cleanName(`  Cours\n de${reversed}  Caen `)).toBe('Cours de Caen');
    expect(cleanName('a'.repeat(500))).toHaveLength(NAME_MAX);
    // An emoji is never cut in half: the address could not be written.
    const pill = String.fromCodePoint(0x1f48a);
    expect(() => writeParcours({ name: pill.repeat(200), lessons: ['clairance'], date: null })).not.toThrow();
    expect([...cleanName(pill.repeat(200))]).toHaveLength(NAME_MAX);
  });
});

describe('the list being composed', () => {
  it('moves a lesson by one place and stops at both ends', () => {
    expect(moveLesson(['a', 'b', 'c'], 'c', -1)).toEqual(['a', 'c', 'b']);
    expect(moveLesson(['a', 'b', 'c'], 'a', 1)).toEqual(['b', 'a', 'c']);
    expect(moveLesson(['a', 'b'], 'a', -1)).toEqual(['a', 'b']);
    expect(moveLesson(['a', 'b'], 'b', 1)).toEqual(['a', 'b']);
  });

  it('compares titles without accents or case', () => {
    expect(searchable('Héparines : L’Été')).toBe("heparines : l'ete");
  });
});
