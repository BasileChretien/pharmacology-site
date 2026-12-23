import { describe, expect, it } from 'vitest';
import { strings } from '../src/i18n';
import {
  BASELINES,
  countsOf,
  differenceOf,
  EFFECTS,
  INTERVAL_CONTROLS,
  INTERVAL_DEFAULTS,
  intervalView,
  RELEVANCE,
  REDUCTIONS,
  RISK_CONTROLS,
  RISK_DEFAULTS,
  riskView,
  SIZES,
} from '../src/lib/trial';

const risk = (baseline: number, reduction: number) => ({ baseline: BASELINES.indexOf(baseline), reduction: REDUCTIONS.indexOf(reduction) });
const trial = (size: number, effect: number) => ({ size: SIZES.indexOf(size), effect: EFFECTS.indexOf(effect) });

describe('risk in 100 people', () => {
  it('keeps whole people for every position of the controls', () => {
    for (const b of BASELINES) {
      for (const r of REDUCTIONS) {
        const c = countsOf(risk(b, r));
        expect(Number.isInteger(c.treated)).toBe(true);
        expect(Number.isInteger(c.spared)).toBe(true);
        expect(c.treated + c.spared + c.free).toBe(100);
        expect(c.spared).toBeGreaterThan(0);
      }
    }
  });

  it('gives the same relative reduction and very different absolute ones', () => {
    const high = countsOf(risk(40, 50));
    const low = countsOf(risk(4, 50));
    expect(high.spared).toBe(20);
    expect(low.spared).toBe(2);
    expect(high.nnt).toBe(5);
    expect(low.nnt).toBe(50);
  });

  it('rounds the number needed to treat up to a whole person', () => {
    expect(countsOf(risk(8, 75)).nnt).toBe(17);
  });

  it('draws 100 people in all and describes them in words', () => {
    const view = riskView(risk(20, 25), strings);
    const circles = Object.values(view.paths).join('').match(/M/g) ?? [];
    expect(circles).toHaveLength(100);
    expect(view.description).toContain('15');
    expect(view.texts.outNnt).toBe('20');
  });
});

describe('wording of a single event', () => {
  it('puts no plural verb after a count that can be 1', () => {
    for (const state of [risk(4, 25), risk(4, 75)]) {
      expect(riskView(state, strings).description).not.toMatch(/\b1 (l'|auraient)/);
    }
  });
});

describe('confidence interval of a difference', () => {
  it('is centred on the observed difference and narrows with the size of the trial', () => {
    const small = differenceOf(trial(50, 10));
    const large = differenceOf(trial(5000, 10));
    expect((small.low + small.high) / 2).toBeCloseTo(10, 8);
    expect(small.high - small.low).toBeGreaterThan(5 * (large.high - large.low));
  });

  it('matches a hand calculation', () => {
    // 20 % and 10 % in two groups of 200: 1.96 x sqrt(0.16/200 + 0.09/200) = 6.93 points
    const d = differenceOf(trial(200, 10));
    expect(d.low).toBeCloseTo(3.07, 2);
    expect(d.high).toBeCloseTo(16.93, 2);
  });

  it('reaches every verdict', () => {
    const verdicts = new Set(SIZES.flatMap((s) => EFFECTS.map((e) => differenceOf(trial(s, e)).verdict)));
    expect(verdicts).toEqual(new Set(['unsure', 'small', 'possible', 'relevant']));
    expect(differenceOf(trial(5000, 2)).verdict).toBe('small');
    expect(differenceOf(trial(50, 10)).verdict).toBe('unsure');
    expect(differenceOf(trial(5000, 10)).low).toBeGreaterThan(RELEVANCE);
  });
});

describe('wording', () => {
  it('has a label and a slider text for every control', () => {
    const a = riskView(RISK_DEFAULTS, strings);
    const b = intervalView(INTERVAL_DEFAULTS, strings);
    for (const c of RISK_CONTROLS) {
      expect(strings.riskGrid.controls).toHaveProperty(c.name);
      expect(a.texts[c.name]).toBeTruthy();
    }
    for (const c of INTERVAL_CONTROLS) {
      expect(strings.trialInterval.controls).toHaveProperty(c.name);
      expect(b.texts[c.name]).toBeTruthy();
    }
  });
});
