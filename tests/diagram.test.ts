import { describe, expect, it } from 'vitest';
import {
  clampToControl,
  fill,
  hiddenUnless,
  numberFormatter,
  sanitizeState,
  significantFormatter,
  type Control,
} from '../src/lib/diagram';

describe('fill', () => {
  it('replaces every placeholder', () => {
    expect(fill('{a} then {b}, {a} again', { a: 'x', b: 2 })).toBe('x then 2, x again');
  });

  it('refuses a template whose placeholder has no value', () => {
    expect(() => fill('{missing}', {})).toThrow(/missing/);
  });
});

describe('number formatters', () => {
  it('write decimals as the locale does', () => {
    expect(numberFormatter('fr-FR')(1.25)).toBe('1,3');
    expect(numberFormatter('en-US')(1.25)).toBe('1.3');
    expect(numberFormatter('fr-FR', 2)(1.5)).toBe('1,5');
  });

  it('keep small values readable', () => {
    expect(significantFormatter('fr-FR')(0.02)).toBe('0,02');
    expect(significantFormatter('en-US')(20)).toBe('20');
  });
});

describe('controls', () => {
  const range = { kind: 'range', name: 'x', min: 0, max: 1, step: 0.1 } as const;
  const controls: Control[] = [range, { kind: 'choice', name: 'type', options: ['a', 'b'] }];
  const defaults = { x: 0.5, type: 'a' };

  it('keeps a value inside its range and on its step', () => {
    expect(clampToControl(0.34, range)).toBe(0.3);
    expect(clampToControl(7, range)).toBe(1);
    expect(clampToControl(-1, range)).toBe(0);
    expect(clampToControl(Number.NaN, range)).toBe(0);
  });

  it('falls back to the defaults for missing or unknown values', () => {
    expect(sanitizeState({}, controls, defaults)).toEqual(defaults);
    expect(sanitizeState({ x: '0.72', type: 'zzz' }, controls, defaults)).toEqual({ x: 0.7, type: 'a' });
    expect(sanitizeState({ type: 'b' }, controls, defaults)).toEqual({ x: 0.5, type: 'b' });
  });

  it('hides only what the view says is not shown', () => {
    expect(hiddenUnless(false)).toEqual({ hidden: 'hidden' });
    expect(hiddenUnless(true)).toEqual({});
    expect(hiddenUnless(undefined)).toEqual({});
  });
});
