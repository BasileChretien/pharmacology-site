// Half-life from clearance and volume of distribution, one compartment, fictitious drug:
// what remains of the starting concentration over time, with a mark at each half-life.
import type { Strings } from '../i18n';
import { fill, numberFormatter, type Control, type DiagramState, type View } from './diagram';
import { halfLife } from './pk';
import { areaUnder, functionPath, linearScale, samples, xRange, yRange, type Frame } from './plot';

export const FRAME: Frame = { width: 440, height: 270, left: 44, right: 14, top: 14, bottom: 34 };
export const DURATION = 72;
export const T_TICKS = [0, 12, 24, 36, 48, 60, 72];
export const PERCENT_TICKS = [0, 25, 50, 75, 100];
export const MARKS = 5;

export const CL_VALUES = [1, 2, 2.5, 5, 10, 20];
export const VD_VALUES = [10, 25, 50, 100, 200];

export const CONTROLS: readonly Control[] = [
  { kind: 'range', name: 'cl', min: 0, max: CL_VALUES.length - 1, step: 1 },
  { kind: 'range', name: 'vd', min: 0, max: VD_VALUES.length - 1, step: 1 },
];
export const DEFAULTS: DiagramState = { cl: CL_VALUES.indexOf(5), vd: VD_VALUES.indexOf(50) };

export const xPosition = linearScale([0, DURATION], xRange(FRAME));
export const yPosition = linearScale([0, 100], yRange(FRAME));
const TS = samples(0, DURATION, 145);

function pick(values: readonly number[], index: number | string | undefined): number {
  const value = values[Number(index)];
  if (value === undefined) throw new RangeError(`No value at position ${index}`);
  return value;
}

export function paramsOf(state: DiagramState): { cl: number; vd: number; halfLife: number } {
  const cl = pick(CL_VALUES, state.cl);
  const vd = pick(VD_VALUES, state.vd);
  return { cl, vd, halfLife: halfLife(cl, vd) };
}

/** Percent of the starting concentration left after a time. */
export function remaining(t: number, halfLifeHours: number): number {
  return 100 * 0.5 ** (t / halfLifeHours);
}

function curvePath(halfLifeHours: number): string {
  return functionPath(TS, (at) => remaining(at, halfLifeHours), xPosition, yPosition);
}

export function halfLifeView(state: DiagramState, t: Strings): View {
  const n = numberFormatter(t.locale);
  const p = paramsOf(state);
  const start = paramsOf(DEFAULTS);
  const unit = (value: number, name: string): string => fill(t.units.withUnit, { value: n(value), unit: name });
  const d = t.halfLife.describe;
  const parts = [fill(d.main, { cl: n(p.cl), vd: n(p.vd), halfLife: n(p.halfLife), five: n(MARKS * p.halfLife) })];
  if (p.halfLife > start.halfLife * 1.001) parts.push(d.longer);
  if (p.halfLife < start.halfLife * 0.999) parts.push(d.shorter);
  if (MARKS * p.halfLife > DURATION) parts.push(fill(d.beyond, { duration: n(DURATION) }));

  const view: View = {
    paths: {
      curve: curvePath(p.halfLife),
      reference: curvePath(start.halfLife),
      area: areaUnder(curvePath(p.halfLife), xPosition(0), xPosition(DURATION), yPosition(0)),
    },
    texts: {
      cl: unit(p.cl, t.units.clearance),
      vd: unit(p.vd, t.units.litres),
      outHalfLife: unit(p.halfLife, t.units.hours),
      outFive: unit(MARKS * p.halfLife, t.units.hours),
    },
    attrs: {},
    shown: {},
    description: parts.join(' '),
  };
  for (let i = 1; i <= MARKS; i += 1) {
    const at = i * p.halfLife;
    view.attrs[`mark${i}`] = { cx: xPosition(at), cy: yPosition(remaining(at, p.halfLife)) };
    view.attrs[`drop${i}`] = { x1: xPosition(at), x2: xPosition(at), y1: yPosition(remaining(at, p.halfLife)), y2: yPosition(0) };
    view.shown[`mark${i}`] = at <= DURATION;
  }
  return view;
}
