import { describe, expect, it } from 'vitest';
import { clock, examScore, mark, tickLimit, type ExamItem, type ExamOption } from '../src/lib/mock-exam';

const base = {
  id: 'q',
  stem: 'Question ?',
  points: 1,
  explanation: 'Parce que.',
  sources: ['l#s'],
};
const opt = (text: string, correct: boolean, m?: ExamOption['mark']): ExamOption => ({
  text,
  correct,
  ...(m ? { mark: m } : {}),
});
/** The published examples number the answers from 1. */
const ticks = (...numbers: number[]) => ({
  selected: numbers.map((n) => n - 1),
});

describe('the worked examples of the national marking rules', () => {
  const vowels1: ExamItem = {
    ...base,
    type: 'qrm',
    options: [opt('e', true, 'indispensable'), opt('z', false, 'inacceptable'), opt('y', true), opt('l', false)],
  };
  it.each([
    [[1, 3], 1],
    [[1], 0.5],
    [[3], 0],
    [[1, 2, 3], 0],
    [[1, 3, 4], 0.5],
  ])('QRM example 1: %j gives %d', (selected, points) => {
    expect(mark(vowels1, ticks(...selected))).toBe(points);
  });

  const vowels2: ExamItem = {
    ...base,
    type: 'qrm',
    options: [opt('e', true, 'indispensable'), opt('z', false), opt('y', true), opt('l', false)],
  };
  it.each([
    [[1, 3], 1],
    [[1], 0.5],
    [[3], 0],
    [[1, 2, 3], 0.5],
    [[1, 2, 4], 0],
    [[1, 2, 3, 4], 0.2],
  ])('QRM example 2: %j gives %d', (selected, points) => {
    expect(mark(vowels2, ticks(...selected))).toBe(points);
  });

  const single: ExamItem = {
    ...base,
    type: 'qru',
    options: [opt('56', false), opt('20', false), opt('26', true), opt('6', false)],
  };
  it('QRU: the right answer alone gives the point', () => {
    expect([1, 2, 3, 4].map((n) => mark(single, ticks(n)))).toEqual([0, 0, 1, 0]);
  });

  const announced: ExamItem = {
    ...base,
    type: 'qrp',
    options: [
      opt('e', true, 'indispensable'),
      opt('z', false, 'inacceptable'),
      opt('y', true),
      opt('l', false),
      opt('i', true),
    ],
  };
  it.each([
    [[1, 3, 5], 1],
    [[1, 3, 4], 2 / 3],
    [[1, 2, 3], 0],
    [[3, 4, 5], 0],
  ])('QRP: %j gives %d', (selected, points) => {
    expect(mark(announced, ticks(...selected))).toBeCloseTo(points, 10);
  });

  const long: ExamItem = {
    ...base,
    type: 'qrp-longue',
    options: 'ezylibcsfgmnpatdqrwxkv'.split('').map((letter) => opt(letter, 'eyia'.includes(letter))),
  };
  it.each([
    [[1, 3, 5, 14], 1],
    [[1, 3, 5, 10], 0.75],
    [[1, 3, 4, 10], 0.5],
    [[1, 2, 4, 6], 0.25],
    [[2, 4, 6, 7], 0],
  ])('long QRP: %j gives %d', (selected, points) => {
    expect(mark(long, ticks(...selected))).toBe(points);
  });

  it('zones: two right out of three expected give two thirds', () => {
    const zones: ExamItem = {
      ...base,
      type: 'zone',
      options: [opt('a', true), opt('b', true), opt('c', true), opt('d', false)],
    };
    expect(mark(zones, ticks(1, 2, 4))).toBeCloseTo(2 / 3, 10);
  });
});

describe('mark', () => {
  it('counts a five-option question as the pharmacy internship does: 5, 4 or 3 coherences', () => {
    const item: ExamItem = {
      ...base,
      type: 'qrm',
      points: 2,
      options: [opt('a', true), opt('b', true), opt('c', false), opt('d', false), opt('e', false)],
    };
    expect(mark(item, ticks(1, 2))).toBe(2);
    expect(mark(item, ticks(1))).toBe(1);
    expect(mark(item, ticks(1, 3))).toBeCloseTo(0.4, 10);
    expect(mark(item, ticks(3, 4))).toBe(0);
  });

  it('gives nothing for an empty answer, even when leaving all blank would be close', () => {
    const item: ExamItem = {
      ...base,
      type: 'qrm',
      options: [opt('a', true), opt('b', false), opt('c', false), opt('d', false)],
    };
    expect(mark(item, {})).toBe(0);
  });

  it('gives nothing when more options are ticked than announced', () => {
    const item: ExamItem = {
      ...base,
      type: 'qrp',
      options: [opt('a', true), opt('b', true), opt('c', false), opt('d', false)],
    };
    expect(mark(item, ticks(1, 2, 3))).toBe(0);
  });

  it('gives a short answer full, half or no points', () => {
    const item: ExamItem = {
      ...base,
      type: 'qroc',
      answer: 'naloxone',
      accept: ['chlorhydrate de naloxone'],
      partial: ['antagoniste des opioïdes'],
    };
    expect(mark(item, { text: 'La naloxone' })).toBe(1);
    expect(mark(item, { text: 'chlorhydrate de Naloxone' })).toBe(1);
    expect(mark(item, { text: 'antagoniste des opioides' })).toBe(0.5);
    expect(mark(item, { text: 'flumazénil' })).toBe(0);
    expect(mark(item, { text: '  ' })).toBe(0);
  });

  it('gives a calculation all or nothing', () => {
    const item: ExamItem = {
      ...base,
      type: 'calcul',
      answer: '12,5',
      points: 3,
    };
    expect(mark(item, { text: '12.5' })).toBe(3);
    expect(mark(item, { text: '125' })).toBe(0);
  });

  it('weighs the criteria found in a written answer', () => {
    const item: ExamItem = {
      ...base,
      type: 'redaction',
      points: 10,
      criteria: [
        { text: 'a', points: 3 },
        { text: 'b', points: 1 },
        { text: 'c', points: 1 },
      ],
    };
    expect(mark(item, { selected: [0] })).toBe(6);
    expect(mark(item, { selected: [0, 1, 2] })).toBe(10);
    expect(mark(item, { text: 'un texte non corrigé' })).toBe(0);
  });
});

describe('tickLimit', () => {
  const options = [opt('a', true), opt('b', true), opt('c', false), opt('d', false)];
  it('is one, the announced number, or none', () => {
    expect(tickLimit({ type: 'qru', options })).toBe(1);
    expect(tickLimit({ type: 'qrp', options })).toBe(2);
    expect(tickLimit({ type: 'zone', options })).toBe(2);
    expect(tickLimit({ type: 'qrm', options })).toBeNull();
  });
});

describe('examScore', () => {
  it('adds the points and brings them to 20', () => {
    const items: ExamItem[] = [
      { ...base, id: 'a', type: 'calcul', answer: '4', points: 3 },
      { ...base, id: 'b', type: 'calcul', answer: '5', points: 1 },
    ];
    expect(examScore(items, new Map([['a', { text: '4' }]]))).toEqual({
      points: 3,
      total: 4,
      outOf20: 15,
    });
    expect(examScore([], new Map())).toEqual({
      points: 0,
      total: 0,
      outOf20: 0,
    });
  });
});

describe('clock', () => {
  it('shows minutes and seconds, then the time past the end', () => {
    expect(clock(480)).toBe('08:00');
    expect(clock(61)).toBe('01:01');
    expect(clock(-5)).toBe('+00:05');
    expect(clock(10800)).toBe('180:00');
  });
});
