// One-compartment model with first-order absorption and elimination (single dose), for teaching.
// Units as in pk.ts: clearance in L/h, volume in L, dose in mg, time in h, concentration in mg/L.

export interface OralDose {
  dose: number;
  /** Fraction of the dose that reaches the circulation, 0 to 1. */
  f: number;
  /** Absorption rate constant, per hour. */
  ka: number;
  cl: number;
  vd: number;
}

function requirePositive(value: number, name: string): void {
  if (!Number.isFinite(value) || value <= 0) {
    throw new RangeError(`${name} must be a positive number, got ${value}`);
  }
}

function rates(d: OralDose): { ka: number; ke: number } {
  requirePositive(d.ka, 'Absorption rate');
  requirePositive(d.cl, 'Clearance');
  requirePositive(d.vd, 'Volume of distribution');
  if (!(d.f > 0 && d.f <= 1)) throw new RangeError(`Bioavailability must be above 0 and at most 1, got ${d.f}`);
  if (!Number.isFinite(d.dose) || d.dose < 0) throw new RangeError(`Dose must be 0 or more, got ${d.dose}`);
  const ke = d.cl / d.vd;
  if (Math.abs(d.ka - ke) < 1e-9) throw new RangeError('Absorption and elimination rates must differ');
  return { ka: d.ka, ke };
}

/** C(t) = F × D × ka / (V × (ka − ke)) × (e^(−ke×t) − e^(−ka×t)) */
export function oralConcentration(t: number, d: OralDose): number {
  const { ka, ke } = rates(d);
  if (t <= 0) return 0;
  return ((d.f * d.dose * ka) / (d.vd * (ka - ke))) * (Math.exp(-ke * t) - Math.exp(-ka * t));
}

/** Time of the peak concentration. */
export function oralTmax(d: OralDose): number {
  const { ka, ke } = rates(d);
  return Math.log(ka / ke) / (ka - ke);
}
