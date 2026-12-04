// What the sandbox shows, computed without touching the page.
import { curve, halfLife, steadyState, type Regimen } from './pk';

/** Fictitious target zone, in mg/L. It belongs to no real medicine. */
export const TARGET_ZONE = { min: 1.5, max: 4 } as const;

export const DEFAULT_REGIMEN: Regimen = {
  mode: 'bolus',
  cl: 5,
  vd: 50,
  dose: 100,
  interval: 8,
  loadingDose: null,
};

export const DURATION_HOURS = 120;
export const CURVE_POINTS = 481;
export const HALF_LIVES_TO_PLATEAU = 5;

const MIN_Y_MAX = 8;
const Y_STEPS = [8, 10, 12, 16, 20, 30, 40, 60, 80, 120, 160, 240, 320];

export interface Plot {
  width: number;
  height: number;
  left: number;
  right: number;
  top: number;
  bottom: number;
}

export const PLOT: Plot = { width: 640, height: 300, left: 52, right: 12, top: 12, bottom: 40 };

/** Loading dose that reaches the average steady-state level at once. */
export function withLoadingDose(regimen: Regimen, enabled: boolean): Regimen {
  const target = steadyState(regimen).average;
  return { ...regimen, loadingDose: enabled ? target * regimen.vd : null };
}

/** Top of the vertical axis: never below the default, so that a rise looks like a rise. */
export function yAxisMax(...regimens: Regimen[]): number {
  const highest = Math.max(
    TARGET_ZONE.max,
    ...regimens.flatMap((r) => [steadyState(r).peak, (r.loadingDose ?? 0) / r.vd]),
  );
  const needed = Math.max(MIN_Y_MAX, highest * 1.1);
  return Y_STEPS.find((step) => step >= needed) ?? Math.ceil(needed / 100) * 100;
}

export function xPosition(t: number, plot: Plot = PLOT): number {
  return plot.left + (t / DURATION_HOURS) * (plot.width - plot.left - plot.right);
}

export function yPosition(c: number, yMax: number, plot: Plot = PLOT): number {
  const usable = plot.height - plot.top - plot.bottom;
  return plot.top + usable * (1 - Math.min(c, yMax) / yMax);
}

export function curvePath(regimen: Regimen, yMax: number): string {
  return curve(regimen, DURATION_HOURS, CURVE_POINTS)
    .map((p, i) => `${i === 0 ? 'M' : 'L'}${xPosition(p.t).toFixed(1)},${yPosition(p.c, yMax).toFixed(1)}`)
    .join(' ');
}

export type ZonePosition = 'below' | 'inside' | 'above';

export function zonePosition(concentration: number): ZonePosition {
  if (concentration < TARGET_ZONE.min) return 'below';
  return concentration > TARGET_ZONE.max ? 'above' : 'inside';
}

export interface Readouts {
  halfLife: number;
  average: number;
  peak: number;
  trough: number;
  plateauTime: number;
  averageZone: ZonePosition;
}

export function readouts(regimen: Regimen): Readouts {
  const t = halfLife(regimen.cl, regimen.vd);
  const ss = steadyState(regimen);
  return {
    halfLife: t,
    average: ss.average,
    peak: ss.peak,
    trough: ss.trough,
    plateauTime: HALF_LIVES_TO_PLATEAU * t,
    averageZone: zonePosition(ss.average),
  };
}
