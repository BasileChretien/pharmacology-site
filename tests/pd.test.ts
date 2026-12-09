import { describe, expect, it } from 'vitest';
import {
  agonistClass,
  hillEffect,
  withCompetitiveAntagonist,
  withIntrinsicActivity,
  withIrreversibleAntagonist,
} from '../src/lib/pd';

const drug = { emax: 100, ec50: 2, hill: 1 };

describe('hillEffect', () => {
  it('gives half of the maximum at the EC50, whatever the slope', () => {
    expect(hillEffect(2, drug)).toBeCloseTo(50, 10);
    expect(hillEffect(2, { ...drug, hill: 3 })).toBeCloseTo(50, 10);
    expect(hillEffect(5, { emax: 60, ec50: 5, hill: 2 })).toBeCloseTo(30, 10);
  });

  it('matches the worked example of the lesson: 75 % at three times the EC50', () => {
    expect(hillEffect(6, drug)).toBeCloseTo(75, 10);
  });

  it('is zero without drug, rises with concentration and never passes the plateau', () => {
    expect(hillEffect(0, drug)).toBe(0);
    expect(hillEffect(1, drug)).toBeLessThan(hillEffect(4, drug));
    expect(hillEffect(1e9, drug)).toBeLessThanOrEqual(100);
    expect(hillEffect(1e9, drug)).toBeGreaterThan(99.9);
  });

  it('is steeper around the EC50 when the Hill coefficient is higher', () => {
    const steep = { ...drug, hill: 4 };
    expect(hillEffect(1, steep)).toBeLessThan(hillEffect(1, drug));
    expect(hillEffect(4, steep)).toBeGreaterThan(hillEffect(4, drug));
  });

  it('refuses impossible parameters', () => {
    expect(() => hillEffect(1, { ...drug, ec50: 0 })).toThrow(RangeError);
    expect(() => hillEffect(1, { ...drug, hill: -1 })).toThrow(RangeError);
    expect(() => hillEffect(1, { ...drug, emax: -5 })).toThrow(RangeError);
  });
});

describe('agonists', () => {
  it('lower the plateau with intrinsic activity and keep the EC50', () => {
    const partial = withIntrinsicActivity(drug, 0.4);
    expect(partial.emax).toBeCloseTo(40);
    expect(partial.ec50).toBe(drug.ec50);
    expect(hillEffect(1e9, withIntrinsicActivity(drug, 0))).toBe(0);
    expect(() => withIntrinsicActivity(drug, 1.2)).toThrow(RangeError);
  });

  it('are named from their intrinsic activity', () => {
    expect(agonistClass(1)).toBe('full');
    expect(agonistClass(0.3)).toBe('partial');
    expect(agonistClass(0)).toBe('antagonist');
  });
});

describe('antagonists', () => {
  it('competitive: the curve moves right, the plateau stays, more agonist restores the effect', () => {
    const blocked = withCompetitiveAntagonist(drug, 10);
    expect(blocked.emax).toBe(drug.emax);
    expect(blocked.ec50).toBe(20);
    expect(hillEffect(6, blocked)).toBeLessThan(hillEffect(6, drug));
    expect(hillEffect(60, blocked)).toBeCloseTo(hillEffect(6, drug), 10);
    expect(() => withCompetitiveAntagonist(drug, 0.5)).toThrow(RangeError);
  });

  it('irreversible, no spare receptors: the plateau falls and the EC50 stays', () => {
    const blocked = withIrreversibleAntagonist(drug, 0.3);
    expect(blocked.emax).toBeCloseTo(70);
    expect(blocked.ec50).toBe(drug.ec50);
    expect(hillEffect(1e9, blocked)).toBeLessThan(70.001);
    expect(() => withIrreversibleAntagonist(drug, 2)).toThrow(RangeError);
  });
});
