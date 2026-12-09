// The same fictitious drug by mouth and by vein: the oral curve against the intravenous one.
// mode "measure": same dose by both routes, the ratio of the areas gives F.
// mode "relay": the oral dose is the intravenous dose divided by F, and the areas are equal.
// mode "relative": the reference is another oral form of the same drug, not the vein.
// mode "release": the reference is the same form absorbed slowly, as it was designed.
import type { Strings } from '../i18n';
import { fill, numberFormatter, type Control, type DiagramState, type View } from './diagram';
import { oralConcentration, oralTmax, type OralDose } from './pk-oral';
import { functionPath, linearScale, samples, xRange, yRange, type Frame } from './plot';

export type BioavailabilityMode = 'measure' | 'relay' | 'relative' | 'release';
export const MODES: readonly BioavailabilityMode[] = ['measure', 'relay', 'relative', 'release'];
/** The oral form taken as the reference in the mode "relative". */
export const REFERENCE_FORM = { f: 0.75, ka: 1 };

export const IV_DOSE = 100;
export const CL = 5;
export const VD = 50;
export const F_VALUES = [0.25, 0.5, 0.75, 1];
/** Absorption rate constants, per hour: slow, medium, fast. */
export const KA_VALUES = [0.3, 1, 3];
export const SPEEDS = ['slow', 'medium', 'fast'] as const;
export const DURATION = 24;
export const C_AXIS_MAX = 2;
export const T_TICKS = [0, 4, 8, 12, 16, 20, 24];
export const C_TICKS = [0, 0.5, 1, 1.5, 2];

export const FRAME: Frame = { width: 440, height: 270, left: 44, right: 14, top: 14, bottom: 34 };

export const CONTROLS: readonly Control[] = [
  { kind: 'range', name: 'f', min: 0, max: F_VALUES.length - 1, step: 1 },
  { kind: 'range', name: 'ka', min: 0, max: KA_VALUES.length - 1, step: 1 },
];
const START: DiagramState = { f: F_VALUES.indexOf(0.5), ka: KA_VALUES.indexOf(1) };
export const DEFAULTS: Record<BioavailabilityMode, DiagramState> = {
  measure: START,
  relay: START,
  relative: START,
  release: { f: F_VALUES.indexOf(0.75), ka: 0 },
};

export const xPosition = linearScale([0, DURATION], xRange(FRAME));
export const yPosition = linearScale([0, C_AXIS_MAX], yRange(FRAME));
const TS = samples(0, DURATION, 145);

/** Concentration after an intravenous bolus of the reference dose. */
export function ivConcentration(t: number): number {
  return (IV_DOSE / VD) * Math.exp((-CL / VD) * t);
}

export interface Comparison {
  oral: OralDose;
  speed: (typeof SPEEDS)[number];
  /** Areas under the curve to infinity, mg·h/L. */
  aucIv: number;
  aucOral: number;
  cmax: number;
  tmax: number;
  /** The oral form drawn as the reference, when the reference is not the vein. */
  reference?: OralDose;
}

export function comparisonOf(mode: BioavailabilityMode, state: DiagramState): Comparison {
  const f = F_VALUES[Number(state.f)];
  const ka = KA_VALUES[Number(state.ka)];
  const speed = SPEEDS[Number(state.ka)];
  if (f === undefined || ka === undefined || speed === undefined) throw new RangeError('Unknown position of a control');
  const oral: OralDose = { dose: mode === 'relay' ? IV_DOSE / f : IV_DOSE, f, ka, cl: CL, vd: VD };
  const tmax = oralTmax(oral);
  const reference: OralDose | undefined =
    mode === 'relative'
      ? { ...oral, ...REFERENCE_FORM }
      : mode === 'release'
        ? { ...oral, ka: KA_VALUES[0] ?? ka }
        : undefined;
  return { oral, speed, aucIv: IV_DOSE / CL, aucOral: (f * oral.dose) / CL, cmax: oralConcentration(tmax, oral), tmax, reference };
}

export function bioavailabilityView(mode: BioavailabilityMode, state: DiagramState, t: Strings): View {
  const n = numberFormatter(t.locale);
  const n2 = numberFormatter(t.locale, 2);
  const c = comparisonOf(mode, state);
  const oral = (at: number): number => oralConcentration(at, c.oral);
  const curve = functionPath(TS, oral, xPosition, yPosition);
  const withUnit = (value: string, unit: string): string => fill(t.units.withUnit, { value, unit });
  const values = {
    ivDose: n(IV_DOSE),
    oralDose: n(c.oral.dose),
    f: n(100 * c.oral.f),
    fraction: n2(c.oral.f),
    aucIv: n(c.aucIv),
    aucOral: n(c.aucOral),
    cmax: n2(c.cmax),
    tmax: n(c.tmax),
    speed: t.bioavailability.speeds[c.speed],
  };
  const d = t.bioavailability.describe;
  const px = xPosition(c.tmax);
  const ref = c.reference;
  const referenceCurve = ref ? (at: number): number => oralConcentration(at, ref) : ivConcentration;
  const refTmax = ref ? oralTmax(ref) : 0;
  const refCmax = ref ? oralConcentration(refTmax, ref) : ivConcentration(0);
  const more = {
    ...values,
    cmaxRef: n2(refCmax),
    tmaxRef: n(refTmax),
    fRef: n(100 * (ref?.f ?? 1)),
    ratio: n(ref ? (100 * c.oral.f) / ref.f : 100 * c.oral.f),
  };
  const same = ref !== undefined && ref.f === c.oral.f && ref.ka === c.oral.ka;
  const faster = ref !== undefined && c.oral.ka > ref.ka;
  const parts = [fill(d[mode], more)];
  if (mode === 'measure' || mode === 'relay') parts.push(fill(d.speed, more));
  if (mode === 'relative' && same) parts.push(d.same);
  if (mode === 'release') parts.push(faster ? d.faster : d.asDesigned);

  return {
    paths: {
      oral: curve,
      under: `${curve}L${xPosition(DURATION)} ${yPosition(0)}L${xPosition(0)} ${yPosition(0)}Z`,
      iv: functionPath(TS, referenceCurve, xPosition, yPosition),
    },
    texts: {
      f: withUnit(values.f, t.units.percent),
      ka: values.speed,
      outOralDose: withUnit(values.oralDose, t.units.dose),
      outAucIv: withUnit(values.aucIv, t.units.auc),
      outAucOral: withUnit(values.aucOral, t.units.auc),
      outCmax: withUnit(values.cmax, t.units.concentration),
      outTmax: withUnit(values.tmax, t.units.hours),
      outCmaxRef: withUnit(more.cmaxRef, t.units.concentration),
      outTmaxRef: withUnit(more.tmaxRef, t.units.hours),
    },
    attrs: {
      peak: { cx: px, cy: yPosition(c.cmax) },
      drop: { x1: px, x2: px, y1: yPosition(c.cmax), y2: yPosition(0) },
    },
    shown: {},
    description: parts.join(' '),
  };
}
