// One-compartment model with first-order elimination, for teaching.
// Units: clearance in L/h, volume in L, dose in mg, time in h, concentration in mg/L.
// Bioavailability is taken as 1 (intravenous administration).

export type Mode = 'bolus' | 'infusion';

export interface Regimen {
  /** 'bolus': a dose every interval. 'infusion': the same amount given continuously. */
  mode: Mode;
  cl: number;
  vd: number;
  /** Amount given per interval. */
  dose: number;
  interval: number;
  /** Replaces the first dose (bolus) or is added at time 0 (infusion). */
  loadingDose: number | null;
}

export interface SteadyState {
  average: number;
  peak: number;
  trough: number;
}

export interface CurvePoint {
  t: number;
  c: number;
}

function requirePositive(value: number, name: string): void {
  if (!Number.isFinite(value) || value <= 0) {
    throw new RangeError(`${name} must be a positive number, got ${value}`);
  }
}

function eliminationRate(cl: number, vd: number): number {
  requirePositive(cl, 'Clearance');
  requirePositive(vd, 'Volume of distribution');
  return cl / vd;
}

export function halfLife(cl: number, vd: number): number {
  return Math.LN2 / eliminationRate(cl, vd);
}

export function loadingDoseFor(targetConcentration: number, vd: number): number {
  requirePositive(vd, 'Volume of distribution');
  return targetConcentration * vd;
}

function bolusConcentration(t: number, r: Regimen, k: number): number {
  const lastDose = Math.floor(t / r.interval);
  let total = 0;
  for (let n = 0; n <= lastDose; n += 1) {
    const amount = n === 0 && r.loadingDose !== null ? r.loadingDose : r.dose;
    total += (amount / r.vd) * Math.exp(-k * (t - n * r.interval));
  }
  return total;
}

function infusionConcentration(t: number, r: Regimen, k: number): number {
  const plateau = r.dose / r.interval / r.cl;
  const fromInfusion = plateau * (1 - Math.exp(-k * t));
  const fromLoading = ((r.loadingDose ?? 0) / r.vd) * Math.exp(-k * t);
  return fromInfusion + fromLoading;
}

export function concentrationAt(t: number, regimen: Regimen): number {
  requirePositive(regimen.interval, 'Dosing interval');
  const k = eliminationRate(regimen.cl, regimen.vd);
  if (t < 0) return 0;
  return regimen.mode === 'bolus'
    ? bolusConcentration(t, regimen, k)
    : infusionConcentration(t, regimen, k);
}

export function steadyState(regimen: Regimen): SteadyState {
  requirePositive(regimen.interval, 'Dosing interval');
  const k = eliminationRate(regimen.cl, regimen.vd);
  const average = regimen.dose / (regimen.cl * regimen.interval);
  if (regimen.mode === 'infusion') {
    return { average, peak: average, trough: average };
  }
  const decay = Math.exp(-k * regimen.interval);
  const peak = regimen.dose / regimen.vd / (1 - decay);
  return { average, peak, trough: peak * decay };
}

/** Time needed to reach a given fraction of the steady-state level. */
export function timeToFractionOfSteadyState(fraction: number, halfLifeHours: number): number {
  if (!(fraction > 0 && fraction < 1)) {
    throw new RangeError(`Fraction must be between 0 and 1, got ${fraction}`);
  }
  requirePositive(halfLifeHours, 'Half-life');
  return halfLifeHours * Math.log2(1 / (1 - fraction));
}

export function curve(regimen: Regimen, duration: number, points: number): CurvePoint[] {
  requirePositive(duration, 'Duration');
  if (!Number.isInteger(points) || points < 2) {
    throw new RangeError(`Points must be an integer of at least 2, got ${points}`);
  }
  const step = duration / (points - 1);
  return Array.from({ length: points }, (_, i) => {
    const t = i === points - 1 ? duration : i * step;
    return { t, c: concentrationAt(t, regimen) };
  });
}
