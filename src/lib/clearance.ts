// Clearance as a picture: a rectangle whose width is the clearance, whose height is the plasma
// concentration and whose area is the amount eliminated per hour. Fictitious drug.
import type { Strings } from '../i18n';
import { fill, numberFormatter, type Control, type DiagramState, type View } from './diagram';
import { linearScale, xRange, yRange, type Frame } from './plot';

export const FRAME: Frame = { width: 440, height: 250, left: 44, right: 14, top: 14, bottom: 34 };
export const CL_AXIS_MAX = 12;
export const C_AXIS_MAX = 10;
export const CL_TICKS = [0, 3, 6, 9, 12];
export const C_TICKS = [0, 2.5, 5, 7.5, 10];

export const CONTROLS: readonly Control[] = [
  { kind: 'range', name: 'renal', min: 0, max: 6, step: 0.5 },
  { kind: 'range', name: 'other', min: 0, max: 6, step: 0.5 },
  { kind: 'range', name: 'c', min: 1, max: 10, step: 1 },
];
export const DEFAULTS: DiagramState = { renal: 2, other: 4, c: 5 };

export const xPosition = linearScale([0, CL_AXIS_MAX], xRange(FRAME));
export const yPosition = linearScale([0, C_AXIS_MAX], yRange(FRAME));

export interface Elimination {
  renal: number;
  other: number;
  total: number;
  c: number;
  /** Amount eliminated per hour: clearance × concentration. */
  rate: number;
  renalRate: number;
}

export function eliminationOf(state: DiagramState): Elimination {
  const renal = Number(state.renal);
  const other = Number(state.other);
  const c = Number(state.c);
  const total = renal + other;
  return { renal, other, total, c, rate: total * c, renalRate: renal * c };
}

export function clearanceView(state: DiagramState, t: Strings): View {
  const n = numberFormatter(t.locale);
  const e = eliminationOf(state);
  const unit = (value: number, name: string): string => fill(t.units.withUnit, { value: n(value), unit: name });
  const top = yPosition(e.c);
  const height = yPosition(0) - top;
  const split = xPosition(e.renal);
  return {
    paths: {},
    texts: {
      renal: unit(e.renal, t.units.clearance),
      other: unit(e.other, t.units.clearance),
      c: unit(e.c, t.units.concentration),
      outTotal: unit(e.total, t.units.clearance),
      outRate: unit(e.rate, t.units.rate),
    },
    attrs: {
      renalBox: { x: xPosition(0), y: top, width: split - xPosition(0), height },
      otherBox: { x: split, y: top, width: xPosition(e.total) - split, height },
    },
    shown: {},
    description: fill(t.clearance.describe, {
      renal: n(e.renal),
      other: n(e.other),
      total: n(e.total),
      c: n(e.c),
      rate: n(e.rate),
      renalRate: n(e.renalRate),
    }),
  };
}
