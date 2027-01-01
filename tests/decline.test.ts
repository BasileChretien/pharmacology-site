import { describe, expect, it } from 'vitest';
import { strings } from '../src/i18n';
import {
  C_AXIS_MAX,
  concentration,
  CONTROLS,
  declineView,
  DEFAULTS,
  distributionEnd,
  FAST_TERM_LIMIT,
  fastShare,
  ONE,
  TWO,
} from '../src/lib/decline';

describe('decline', () => {
  it('has a label for each control and for each model', () => {
    for (const control of CONTROLS) expect(strings.decline.controls).toHaveProperty(control.name);
    expect(Object.keys(strings.decline.options.model)).toEqual(['one', 'two']);
  });

  it('starts both models at the same level, at the top of the chart', () => {
    expect(concentration('one', 0)).toBe(ONE.c0);
    expect(concentration('two', 0)).toBe(TWO.a + TWO.b);
    expect(concentration('two', 0)).toBeLessThanOrEqual(C_AXIS_MAX);
  });

  it('falls faster at first with two compartments, then at the same rate as with one', () => {
    expect(concentration('two', 1)).toBeLessThan(concentration('one', 1));
    const late = (model: string) => concentration(model, 11) / concentration(model, 10);
    expect(late('two')).toBeCloseTo(late('one'), 5);
  });

  it('ends the distribution phase where the fast term falls to the stated share', () => {
    const end = distributionEnd();
    expect(fastShare(end)).toBeCloseTo(FAST_TERM_LIMIT, 6);
    expect(end).toBeGreaterThan(1);
    expect(end).toBeLessThan(3);
  });

  it('names the phase at the chosen moment, and no phase with one compartment', () => {
    const d = strings.decline.describe;
    expect(declineView({ model: 'two', t: 0.5 }, strings).description).toContain(d.distribution);
    expect(declineView({ model: 'two', t: 6 }, strings).description).toContain(d.elimination);
    const one = declineView({ model: 'one', t: 0.5 }, strings);
    expect(one.description).not.toContain(d.distribution);
    expect(one.shown.band).toBe(false);
    expect(declineView(DEFAULTS, strings).shown.band).toBe(true);
  });

  it('reads the concentration at the chosen moment', () => {
    const view = declineView({ model: 'one', t: 2 }, strings);
    expect(view.description).toContain('7,41 mg/L');
    expect(view.texts.t).toBe('2 h');
  });

  it('keep the wash under the curve in step with the curve', () => {
    for (const model of ['one', 'two'] as const) {
      const view = declineView({ model, t: 2 }, strings);
      expect(view.paths.area.startsWith(view.paths.curve)).toBe(true);
    }
  });
});
