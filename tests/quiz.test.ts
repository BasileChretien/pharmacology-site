import { describe, expect, it } from 'vitest';
import { grade, normaliseText, parseNumber, score } from '../src/lib/quiz';
import { questionSchema, type Question } from '../src/lib/schemas';

const q = (input: object): Question => questionSchema.parse(input);
const base = { tracks: ['all'], stem: 'Question ?', explanation: 'Parce que.', sources: [] };

const qru = q({ ...base, id: 'a', type: 'qru', options: [{ text: 'A', correct: true }, { text: 'B' }] });
const qrm = q({
  ...base,
  id: 'b',
  type: 'qrm',
  options: [{ text: 'A', correct: true }, { text: 'B', correct: true }, { text: 'C' }],
});
const calcul = q({ ...base, id: 'c', type: 'calcul', answer: '6,9' });
const entier = q({ ...base, id: 'd', type: 'calcul', answer: '50' });
const qroc = q({ ...base, id: 'e', type: 'qroc', answer: 'Volume de distribution' });

describe('parseNumber', () => {
  it('reads a comma or a point as the decimal mark and ignores spaces', () => {
    expect(parseNumber('6,9')).toBe(6.9);
    expect(parseNumber(' 6.9 ')).toBe(6.9);
    expect(parseNumber('1 250')).toBe(1250);
  });

  it('returns null for text that is not a number', () => {
    expect(parseNumber('')).toBeNull();
    expect(parseNumber('beaucoup')).toBeNull();
    expect(parseNumber('6,9 h')).toBeNull();
  });
});

describe('normaliseText', () => {
  it('ignores case, accents, punctuation and extra spaces', () => {
    expect(normaliseText("  L'État  d'équilibre. ")).toBe('l etat d equilibre');
  });
});

describe('grade: choices', () => {
  it('accepts the one correct option of a single-choice question', () => {
    expect(grade(qru, { selected: [0] })).toBe(true);
    expect(grade(qru, { selected: [1] })).toBe(false);
    expect(grade(qru, { selected: [] })).toBe(false);
  });

  it('needs exactly the correct set for a multiple-choice question', () => {
    expect(grade(qrm, { selected: [0, 1] })).toBe(true);
    expect(grade(qrm, { selected: [1, 0] })).toBe(true);
    expect(grade(qrm, { selected: [0] })).toBe(false);
    expect(grade(qrm, { selected: [0, 1, 2] })).toBe(false);
  });
});

describe('grade: calculations', () => {
  it('accepts the expected value written with a comma or a point', () => {
    expect(grade(calcul, { text: '6,9' })).toBe(true);
    expect(grade(calcul, { text: '6.9' })).toBe(true);
  });

  it('tolerates half of the last digit of the expected answer', () => {
    expect(grade(calcul, { text: '6,93' })).toBe(true);
    expect(grade(calcul, { text: '6,94' })).toBe(true);
    expect(grade(calcul, { text: '7,0' })).toBe(false);
    expect(grade(calcul, { text: '6,8' })).toBe(false);
  });

  it('expects an integer answer exactly', () => {
    expect(grade(entier, { text: '50' })).toBe(true);
    expect(grade(entier, { text: '50,0' })).toBe(true);
    expect(grade(entier, { text: '50,4' })).toBe(false);
  });

  it('rejects an empty or non-numeric answer', () => {
    expect(grade(calcul, { text: '' })).toBe(false);
    expect(grade(calcul, { text: 'sept' })).toBe(false);
  });
});

describe('grade: short text', () => {
  it('compares without case, accents or punctuation', () => {
    expect(grade(qroc, { text: 'volume de distribution' })).toBe(true);
    expect(grade(qroc, { text: ' VOLUME  de distribution. ' })).toBe(true);
    expect(grade(qroc, { text: 'clairance' })).toBe(false);
  });
});

describe('score', () => {
  it('counts correct answers out of the questions answered', () => {
    expect(score([true, false, true])).toEqual({ correct: 2, answered: 3 });
    expect(score([])).toEqual({ correct: 0, answered: 0 });
  });
});
