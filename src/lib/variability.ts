// The same dose in two patients: a reference patient and a second one who differs either by
// what the body does to the drug (clearance) or by how the target answers (sensitivity).
// mode "cause": the reader picks the cause and its direction.
// mode "metaboliser": the second patient is one of four genetic profiles of metabolism.
// Every number is fictitious.
import type { Strings } from '../i18n';
import { fill, numberFormatter, type Control, type DiagramState, type View } from './diagram';
import { hillEffect, type HillParams } from './pd';
import { oralConcentration, type OralDose } from './pk-oral';
import { functionPath, linearScale, samples, type Frame } from './plot';

export type VariabilityMode = 'cause' | 'metaboliser';

export const REFERENCE: OralDose = { dose: 100, f: 1, ka: 1, cl: 5, vd: 50 };
export const RESPONSE: HillParams = { emax: 100, ec50: 1, hill: 1 };
export const DURATION = 24;
export const C_AXIS_MAX = 2;

/** Mode "cause": the second patient's clearance, or the concentration giving half the effect, × this. */
export const LEVELS = [0.5, 1, 2];
/** Mode "metaboliser": clearance of each profile, the rapid one being the reference. */
export const PROFILES = { slow: 0.1, intermediate: 0.5, rapid: 1, ultrarapid: 3 } as const;
export type Profile = keyof typeof PROFILES;
export const PROFILE_NAMES = Object.keys(PROFILES) as Profile[];

export const FRAME: Frame = { width: 440, height: 344, left: 44, right: 14, top: 14, bottom: 34 };
export const PANELS = { concentration: [14, 144], effect: [180, 310] } as const;
export const T_TICKS = [0, 4, 8, 12, 16, 20, 24];
export const C_TICKS = [0, 1, 2];
export const E_TICKS = [0, 50, 100];

export const CONTROLS: Record<VariabilityMode, readonly Control[]> = {
  cause: [
    { kind: 'choice', name: 'cause', options: ['pk', 'pd'] },
    { kind: 'range', name: 'level', min: 0, max: LEVELS.length - 1, step: 1 },
  ],
  metaboliser: [{ kind: 'choice', name: 'profile', options: PROFILE_NAMES }],
};
export const DEFAULTS: Record<VariabilityMode, DiagramState> = {
  cause: { cause: 'pk', level: 0 },
  metaboliser: { profile: 'slow' },
};

export const xPosition = linearScale([0, DURATION], [FRAME.left, FRAME.width - FRAME.right]);
export const cPosition = linearScale([0, C_AXIS_MAX], [PANELS.concentration[1], PANELS.concentration[0]]);
export const ePosition = linearScale([0, 100], [PANELS.effect[1], PANELS.effect[0]]);
const TS = samples(0, DURATION, 145);

export interface Patient {
  drug: OralDose;
  response: HillParams;
}

export function secondPatient(mode: VariabilityMode, state: DiagramState): Patient {
  if (mode === 'metaboliser') {
    const factor = PROFILES[state.profile as Profile];
    if (factor === undefined) throw new RangeError(`Unknown profile "${state.profile}"`);
    return { drug: { ...REFERENCE, cl: REFERENCE.cl * factor }, response: RESPONSE };
  }
  const factor = LEVELS[Number(state.level)];
  if (factor === undefined) throw new RangeError(`No level at position ${state.level}`);
  return state.cause === 'pd'
    ? { drug: REFERENCE, response: { ...RESPONSE, ec50: RESPONSE.ec50 * factor } }
    : { drug: { ...REFERENCE, cl: REFERENCE.cl * factor }, response: RESPONSE };
}

export interface Peaks {
  concentration: number;
  effect: number;
}

/** Hours after the dose at which the two patients are compared. */
export const OBSERVED = 12;

/** Concentration and effect at the observed time. */
export function peaksOf(patient: Patient): Peaks {
  const concentration = oralConcentration(OBSERVED, patient.drug);
  return { concentration, effect: hillEffect(concentration, patient.response) };
}

function compare(a: number, b: number): 'higher' | 'lower' | 'same' {
  if (a > b * 1.01) return 'higher';
  return a < b * 0.99 ? 'lower' : 'same';
}

export function variabilityView(mode: VariabilityMode, state: DiagramState, t: Strings): View {
  const n = numberFormatter(t.locale, 0);
  const n2 = numberFormatter(t.locale, 2);
  const reference: Patient = { drug: REFERENCE, response: RESPONSE };
  const second = secondPatient(mode, state);
  const concentrationOf = (p: Patient) => (at: number) => oralConcentration(at, p.drug);
  const effectOf = (p: Patient) => (at: number) => hillEffect(oralConcentration(at, p.drug), p.response);
  const ref = peaksOf(reference);
  const peaks = peaksOf(second);
  const s = t.variability;
  const withUnit = (value: string, unit: string): string => fill(t.units.withUnit, { value, unit });
  const values = {
    dose: n(REFERENCE.dose),
    at: n(OBSERVED),
    cRef: n2(ref.concentration),
    c: n2(peaks.concentration),
    eRef: n(ref.effect),
    e: n(peaks.effect),
  };
  const level = Number(state.level);
  const cause = state.cause === 'pd' ? 'pd' : 'pk';
  const intro =
    mode === 'metaboliser'
      ? fill(s.describe.profile[state.profile as Profile], values)
      : fill(s.describe[cause][level] ?? '', values);
  const description = [
    intro,
    fill(s.describe.concentration[compare(peaks.concentration, ref.concentration)], values),
    fill(s.describe.effect[compare(peaks.effect, ref.effect)], values),
  ].join(' ');

  return {
    paths: {
      cRef: functionPath(TS, concentrationOf(reference), xPosition, cPosition),
      c: functionPath(TS, concentrationOf(second), xPosition, cPosition),
      eRef: functionPath(TS, effectOf(reference), xPosition, ePosition),
      e: functionPath(TS, effectOf(second), xPosition, ePosition),
    },
    texts: {
      level: mode === 'cause' ? (s.levels[cause][level] ?? '') : '',
      outCRef: withUnit(values.cRef, t.units.concentration),
      outC: withUnit(values.c, t.units.concentration),
      outERef: withUnit(values.eRef, t.units.percent),
      outE: withUnit(values.e, t.units.percent),
    },
    attrs: {
      cursor: { x1: xPosition(OBSERVED), x2: xPosition(OBSERVED), y1: PANELS.concentration[0], y2: PANELS.effect[1] },
    },
    shown: {},
    description,
  };
}
