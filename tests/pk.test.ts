import { describe, expect, it } from 'vitest';
import {
  concentrationAt,
  curve,
  halfLife,
  loadingDoseFor,
  steadyState,
  timeToFractionOfSteadyState,
  type Regimen,
} from '../src/lib/pk';

// Cl 5 L/h and Vd 50 L give k = 0.1 per hour.
const base: Regimen = { mode: 'bolus', cl: 5, vd: 50, dose: 100, interval: 8, loadingDose: null };

describe('halfLife', () => {
  it('is ln 2 x Vd / Cl', () => {
    expect(halfLife(5, 50)).toBeCloseTo(6.931, 3);
  });

  it('doubles when the volume doubles and halves when the clearance doubles', () => {
    expect(halfLife(5, 100)).toBeCloseTo(2 * halfLife(5, 50), 10);
    expect(halfLife(10, 50)).toBeCloseTo(halfLife(5, 50) / 2, 10);
  });

  it('rejects a clearance or volume that is not positive', () => {
    expect(() => halfLife(0, 50)).toThrow();
    expect(() => halfLife(5, -1)).toThrow();
  });
});

describe('concentrationAt, repeated bolus', () => {
  it('starts at dose / Vd', () => {
    expect(concentrationAt(0, base)).toBeCloseTo(2, 10);
  });

  it('is halved one half-life after a single dose', () => {
    const single: Regimen = { ...base, interval: 1000 };
    expect(concentrationAt(halfLife(5, 50), single)).toBeCloseTo(1, 10);
  });

  it('adds each new dose to what remains of the earlier ones', () => {
    const justBefore = 2 * Math.exp(-0.8);
    expect(concentrationAt(8, base)).toBeCloseTo(justBefore + 2, 10);
  });

  it('is zero before the first dose', () => {
    expect(concentrationAt(-1, base)).toBe(0);
  });

  it('uses the loading dose for the first administration only', () => {
    const loaded: Regimen = { ...base, loadingDose: 200 };
    expect(concentrationAt(0, loaded)).toBeCloseTo(4, 10);
    expect(concentrationAt(8, loaded)).toBeCloseTo(4 * Math.exp(-0.8) + 2, 10);
  });
});

describe('concentrationAt, constant infusion', () => {
  const infusion: Regimen = { ...base, mode: 'infusion' };

  it('rises towards rate / Cl', () => {
    expect(concentrationAt(0, infusion)).toBe(0);
    expect(concentrationAt(1000, infusion)).toBeCloseTo(2.5, 6);
  });

  it('reaches about 97 % of the plateau after five half-lives', () => {
    const c = concentrationAt(5 * halfLife(5, 50), infusion);
    expect(c / 2.5).toBeCloseTo(0.96875, 5);
  });

  it('starts on the plateau when the loading dose is Vd x target', () => {
    const loaded: Regimen = { ...infusion, loadingDose: loadingDoseFor(2.5, 50) };
    expect(concentrationAt(0, loaded)).toBeCloseTo(2.5, 10);
    expect(concentrationAt(13, loaded)).toBeCloseTo(2.5, 10);
  });
});

describe('steadyState', () => {
  it('gives an average of dose / (Cl x interval)', () => {
    expect(steadyState(base).average).toBeCloseTo(2.5, 10);
  });

  it('gives the peak and trough of a repeated bolus', () => {
    const ss = steadyState(base);
    expect(ss.peak).toBeCloseTo(2 / (1 - Math.exp(-0.8)), 10);
    expect(ss.trough).toBeCloseTo(ss.peak * Math.exp(-0.8), 10);
  });

  it('has no fluctuation under constant infusion', () => {
    const ss = steadyState({ ...base, mode: 'infusion' });
    expect(ss.peak).toBeCloseTo(2.5, 10);
    expect(ss.trough).toBeCloseTo(2.5, 10);
  });

  it('triples the average when clearance is divided by three', () => {
    expect(steadyState({ ...base, cl: 5 / 3 }).average).toBeCloseTo(7.5, 10);
  });

  it('keeps the average but narrows the swing when the same daily dose is split', () => {
    const split = steadyState({ ...base, dose: 50, interval: 4 });
    const whole = steadyState(base);
    expect(split.average).toBeCloseTo(whole.average, 10);
    expect(split.peak - split.trough).toBeLessThan(whole.peak - whole.trough);
  });

  it('is not changed by a loading dose', () => {
    expect(steadyState({ ...base, loadingDose: 400 })).toEqual(steadyState(base));
  });

  it('matches the simulated curve once enough time has passed', () => {
    const late = 40 * 8;
    expect(concentrationAt(late, base)).toBeCloseTo(steadyState(base).peak, 6);
  });
});

describe('timeToFractionOfSteadyState', () => {
  it('depends on the half-life only', () => {
    expect(timeToFractionOfSteadyState(0.5, 10)).toBeCloseTo(10, 10);
    expect(timeToFractionOfSteadyState(0.75, 10)).toBeCloseTo(20, 10);
    expect(timeToFractionOfSteadyState(0.96875, 10)).toBeCloseTo(50, 8);
  });

  it('rejects a fraction outside 0 to 1', () => {
    expect(() => timeToFractionOfSteadyState(1, 10)).toThrow();
    expect(() => timeToFractionOfSteadyState(0, 10)).toThrow();
  });
});

describe('curve', () => {
  it('returns evenly spaced points from 0 to the duration', () => {
    const points = curve(base, 24, 25);
    expect(points).toHaveLength(25);
    expect(points[0]).toEqual({ t: 0, c: 2 });
    expect(points[24].t).toBe(24);
  });

  it('never returns a negative or non-finite concentration', () => {
    for (const p of curve({ ...base, cl: 0.5, vd: 200 }, 120, 200)) {
      expect(Number.isFinite(p.c) && p.c >= 0).toBe(true);
    }
  });
});
