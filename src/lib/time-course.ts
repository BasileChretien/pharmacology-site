// After a single dose: concentration over time, and the effect that follows it.
import type { Strings } from '../i18n';
import { fill, numberFormatter, type Control, type DiagramState, type View } from './diagram';
import { hillEffect, type HillParams } from './pd';
import { oralConcentration, oralTmax, type OralDose } from './pk-oral';
import { functionPath, linearScale, samples, type Frame } from './plot';

/** Fictitious drug. It belongs to no real medicine. */
export const DRUG: Omit<OralDose, 'dose'> = { f: 1, ka: 1, cl: 5, vd: 50 };
export const RESPONSE: HillParams = { emax: 100, ec50: 1, hill: 1 };
export const DOSES = [50, 100, 150, 200];
export const DURATION = 24;
export const C_MAX_AXIS = 4;

export const FRAME: Frame = { width: 440, height: 344, left: 44, right: 14, top: 14, bottom: 34 };
/** Two panels share the time axis: concentration above, effect below. */
export const PANELS = { concentration: [14, 144], effect: [180, 310] } as const;
export const T_TICKS = [0, 4, 8, 12, 16, 20, 24];
export const C_TICKS = [0, 2, 4];
export const E_TICKS = [0, 50, 100];

export const CONTROLS: readonly Control[] = [
  { kind: 'range', name: 'dose', min: 0, max: DOSES.length - 1, step: 1 },
  { kind: 'range', name: 't', min: 0, max: DURATION, step: 0.5 },
];

export const DEFAULTS: DiagramState = { dose: DOSES.indexOf(100), t: 1 };

export const xPosition = linearScale([0, DURATION], [FRAME.left, FRAME.width - FRAME.right]);
export const cPosition = linearScale([0, C_MAX_AXIS], [PANELS.concentration[1], PANELS.concentration[0]]);
export const ePosition = linearScale([0, 100], [PANELS.effect[1], PANELS.effect[0]]);

const TS = samples(0, DURATION, 145);

export function doseOf(state: DiagramState): OralDose {
  const dose = DOSES[Number(state.dose)];
  if (dose === undefined) throw new RangeError(`No dose at position ${state.dose}`);
  return { ...DRUG, dose };
}

export function timeCourseView(state: DiagramState, t: Strings): View {
  const n = numberFormatter(t.locale);
  const n2 = numberFormatter(t.locale, 2);
  const drug = doseOf(state);
  const time = Number(state.t);
  const concentration = (at: number): number => oralConcentration(at, drug);
  const effect = (at: number): number => hillEffect(concentration(at), RESPONSE);
  const c = concentration(time);
  const e = effect(time);
  const tmax = oralTmax(drug);
  const px = xPosition(time);
  const withUnit = (value: string, unit: string): string => fill(t.units.withUnit, { value, unit });

  return {
    paths: {
      concentration: functionPath(TS, concentration, xPosition, cPosition),
      effect: functionPath(TS, effect, xPosition, ePosition),
    },
    texts: {
      dose: withUnit(n(drug.dose), t.units.dose),
      t: withUnit(n(time), t.units.hours),
      time: withUnit(n(time), t.units.hours),
      concentration: withUnit(n2(c), t.units.concentration),
      effect: withUnit(n(e), t.units.percent),
    },
    attrs: {
      cursor: { x1: px, x2: px, y1: PANELS.concentration[0], y2: PANELS.effect[1] },
      cDot: { cx: px, cy: cPosition(c) },
      eDot: { cx: px, cy: ePosition(e) },
    },
    shown: {},
    description: fill(t.timeCourse.describe, {
      dose: n(drug.dose),
      t: n(time),
      c: n2(c),
      effect: n(e),
      cmax: n2(concentration(tmax)),
      tmax: n(tmax),
    }),
  };
}
