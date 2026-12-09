import { describe, expect, it } from 'vitest';
import { oralConcentration, oralTmax } from '../src/lib/pk-oral';

const dose = { dose: 100, f: 1, ka: 1, cl: 5, vd: 50 };

describe('single oral dose', () => {
  it('starts at zero, rises to a peak at tmax, then falls', () => {
    const tmax = oralTmax(dose);
    expect(tmax).toBeCloseTo(Math.log(10) / 0.9, 10);
    expect(oralConcentration(0, dose)).toBe(0);
    const peak = oralConcentration(tmax, dose);
    expect(peak).toBeGreaterThan(oralConcentration(tmax - 0.5, dose));
    expect(peak).toBeGreaterThan(oralConcentration(tmax + 0.5, dose));
    expect(oralConcentration(200, dose)).toBeLessThan(0.001);
  });

  it('is proportional to the dose and to the fraction absorbed', () => {
    const c = oralConcentration(3, dose);
    expect(oralConcentration(3, { ...dose, dose: 200 })).toBeCloseTo(2 * c, 10);
    expect(oralConcentration(3, { ...dose, f: 0.5 })).toBeCloseTo(c / 2, 10);
  });

  it('peaks below the starting level of an intravenous bolus of the same dose', () => {
    expect(oralConcentration(oralTmax(dose), dose)).toBeLessThan(dose.dose / dose.vd);
  });

  it('refuses impossible parameters', () => {
    expect(() => oralConcentration(1, { ...dose, f: 0 })).toThrow(RangeError);
    expect(() => oralConcentration(1, { ...dose, ka: 0.1 })).toThrow(RangeError);
    expect(() => oralConcentration(1, { ...dose, vd: 0 })).toThrow(RangeError);
    expect(() => oralConcentration(1, { ...dose, dose: -1 })).toThrow(RangeError);
  });
});
