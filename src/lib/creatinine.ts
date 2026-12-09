// The Cockcroft and Gault estimate of creatinine clearance, for a fictitious patient:
// a line of the estimate against age, with a mark at the patient's age.
import type { Strings } from '../i18n';
import { fill, numberFormatter, type Control, type DiagramState, type View } from './diagram';
import { linearScale, linePath, xRange, yRange, type Frame } from './plot';

/** Coefficient of the formula. For women the lesson's source gives 1.04 and 1.05; 1.04 is used. */
export const K = { male: 1.23, female: 1.04 } as const;
export type Sex = keyof typeof K;

export const AGE = { min: 20, max: 100 };
export const CL_AXIS_MAX = 250;
export const AGE_TICKS = [20, 40, 60, 80, 100];
export const CL_TICKS = [0, 50, 100, 150, 200, 250];
export const FRAME: Frame = { width: 440, height: 270, left: 44, right: 14, top: 14, bottom: 34 };

export const CONTROLS: readonly Control[] = [
  { kind: 'choice', name: 'sex', options: ['male', 'female'] },
  { kind: 'range', name: 'age', min: AGE.min, max: AGE.max, step: 5 },
  { kind: 'range', name: 'weight', min: 40, max: 100, step: 5 },
  { kind: 'range', name: 'creatinine', min: 60, max: 300, step: 3 },
];
/** The fictitious patient of the lesson's worked example. */
export const DEFAULTS: DiagramState = { sex: 'male', age: 80, weight: 60, creatinine: 123 };

export const xPosition = linearScale([AGE.min, AGE.max], xRange(FRAME));
export const yPosition = linearScale([0, CL_AXIS_MAX], yRange(FRAME));

/** Creatinine clearance in mL/min: age in years, weight in kg, serum creatinine in µmol/L. */
export function cockcroftGault(sex: Sex, age: number, weight: number, creatinine: number): number {
  if (!(creatinine > 0)) throw new RangeError(`Serum creatinine must be positive, got ${creatinine}`);
  if (!(weight > 0)) throw new RangeError(`Weight must be positive, got ${weight}`);
  return (K[sex] * (140 - age) * weight) / creatinine;
}

export function creatinineView(state: DiagramState, t: Strings): View {
  const n = numberFormatter(t.locale, 0);
  const n2 = numberFormatter(t.locale, 2);
  const sex: Sex = state.sex === 'female' ? 'female' : 'male';
  const age = Number(state.age);
  const weight = Number(state.weight);
  const creatinine = Number(state.creatinine);
  const at = (years: number): number => cockcroftGault(sex, years, weight, creatinine);
  const clearance = at(age);
  const withUnit = (value: string, unit: string): string => fill(t.units.withUnit, { value, unit });
  const s = t.creatinine;
  const px = xPosition(age);

  return {
    paths: {
      line: linePath([
        { x: xPosition(AGE.min), y: yPosition(at(AGE.min)) },
        { x: xPosition(AGE.max), y: yPosition(at(AGE.max)) },
      ]),
    },
    texts: {
      age: withUnit(n(age), s.units.years),
      weight: withUnit(n(weight), s.units.kg),
      creatinine: withUnit(n(creatinine), s.units.creatinine),
      outClearance: withUnit(n(clearance), s.units.clearance),
    },
    attrs: {
      mark: { cx: px, cy: yPosition(clearance) },
      drop: { x1: px, x2: px, y1: yPosition(clearance), y2: yPosition(0) },
    },
    shown: {},
    description: fill(s.describe, {
      sex: s.sexes[sex],
      age: n(age),
      weight: n(weight),
      creatinine: n(creatinine),
      k: n2(K[sex]),
      clearance: n(clearance),
    }),
  };
}
