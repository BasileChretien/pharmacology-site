import { describe, expect, it } from 'vitest';
import { toInlineJson } from '../src/lib/deck-json';
import { cardCountLabel, formatDelay } from '../src/lib/format';

const minute = 60_000;
const day = 24 * 60 * minute;

describe('formatDelay', () => {
  it('chooses the unit that fits the delay', () => {
    expect(formatDelay(10_000)).toBe('maintenant');
    expect(formatDelay(10 * minute)).toBe('10 min');
    expect(formatDelay(5 * 60 * minute)).toBe('5 h');
    expect(formatDelay(11 * day)).toBe('11 j');
    expect(formatDelay(90 * day)).toBe('3 mois');
  });
});

describe('cardCountLabel', () => {
  it('agrees the noun with the count', () => {
    expect(cardCountLabel(0)).toBe('0 carte');
    expect(cardCountLabel(1)).toBe('1 carte');
    expect(cardCountLabel(2)).toBe('2 cartes');
    expect(cardCountLabel(17)).toBe('17 cartes');
  });
});

describe('toInlineJson', () => {
  it('cannot close the script element it is placed in', () => {
    const json = toInlineJson({ text: '</script><script>alert(1)</script>' });
    expect(json).not.toContain('<');
    expect(JSON.parse(json)).toEqual({ text: '</script><script>alert(1)</script>' });
  });
});
