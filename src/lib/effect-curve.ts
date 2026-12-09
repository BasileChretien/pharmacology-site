// The concentration-effect diagram: from the position of its controls to what it shows.
import type { Strings } from '../i18n';
import { fill, numberFormatter, significantFormatter, type Control, type DiagramState, type View } from './diagram';
import {
  agonistClass,
  hillEffect,
  withCompetitiveAntagonist,
  withIntrinsicActivity,
  withIrreversibleAntagonist,
  type HillParams,
} from './pd';
import { functionPath, linearScale, logScale, samples, xRange, yRange, type Frame } from './plot';

export type EffectCurveMode = 'shape' | 'agonist' | 'antagonist';
export const EFFECT_CURVE_MODES: readonly EffectCurveMode[] = ['shape', 'agonist', 'antagonist'];

export const FRAME: Frame = { width: 440, height: 290, left: 44, right: 14, top: 14, bottom: 34 };
export const X_DOMAIN = [0.01, 1000] as const;
export const Y_DOMAIN = [0, 100] as const;
export const X_TICKS = [0.01, 0.1, 1, 10, 100, 1000];
export const Y_TICKS = [0, 25, 50, 75, 100];

/** Sliders move along round values rather than along a raw logarithm. */
export const EC50_VALUES = [0.1, 0.2, 0.5, 1, 2, 5, 10, 20, 50, 100];
export const PROBE_VALUES = [0.02, 0.05, 0.1, 0.2, 0.5, 1, 2, 4, 6, 10, 20, 50, 100, 200, 500];
export const RATIO_VALUES = [2, 5, 10, 20, 50, 100];

/** The fictitious agonist every mode starts from. */
export const REFERENCE: HillParams = { emax: 100, ec50: 2, hill: 1 };

export const CONTROLS: Record<EffectCurveMode, readonly Control[]> = {
  shape: [
    { kind: 'range', name: 'emax', min: 20, max: 100, step: 5 },
    { kind: 'range', name: 'ec50', min: 0, max: EC50_VALUES.length - 1, step: 1 },
    { kind: 'range', name: 'hill', min: 0.5, max: 4, step: 0.5 },
    { kind: 'range', name: 'c', min: 0, max: PROBE_VALUES.length - 1, step: 1 },
  ],
  agonist: [
    { kind: 'range', name: 'alpha', min: 0, max: 1, step: 0.1 },
    { kind: 'range', name: 'ec50b', min: 0, max: EC50_VALUES.length - 1, step: 1 },
  ],
  antagonist: [
    { kind: 'choice', name: 'type', options: ['none', 'competitive', 'irreversible'] },
    { kind: 'range', name: 'ratio', min: 0, max: RATIO_VALUES.length - 1, step: 1 },
    { kind: 'range', name: 'blocked', min: 10, max: 90, step: 10 },
  ],
};

export const DEFAULTS: Record<EffectCurveMode, DiagramState> = {
  shape: { emax: 100, ec50: EC50_VALUES.indexOf(2), hill: 1, c: PROBE_VALUES.indexOf(0.5) },
  agonist: { alpha: 0.5, ec50b: EC50_VALUES.indexOf(2) },
  antagonist: { type: 'none', ratio: RATIO_VALUES.indexOf(10), blocked: 50 },
};

const x = logScale(X_DOMAIN, xRange(FRAME));
const y = linearScale(Y_DOMAIN, yRange(FRAME));
const XS = samples(X_DOMAIN[0], X_DOMAIN[1], 121, true);

export const xPosition = x;
export const yPosition = y;

export function curvePath(params: HillParams): string {
  return functionPath(XS, (c) => hillEffect(c, params), x, y);
}

function pick(values: readonly number[], index: number | string | undefined): number {
  const value = values[Number(index)];
  if (value === undefined) throw new RangeError(`No value at position ${index}`);
  return value;
}

/** The curve drawn in full for a state, and the one drawn dashed beside it. */
export function curvesFor(mode: EffectCurveMode, state: DiagramState): { current: HillParams; reference: HillParams } {
  if (mode === 'shape') {
    return {
      current: { emax: Number(state.emax), ec50: pick(EC50_VALUES, state.ec50), hill: Number(state.hill) },
      reference: REFERENCE,
    };
  }
  if (mode === 'agonist') {
    const b = { ...REFERENCE, ec50: pick(EC50_VALUES, state.ec50b) };
    return { current: withIntrinsicActivity(b, Number(state.alpha)), reference: REFERENCE };
  }
  if (state.type === 'competitive') {
    return { current: withCompetitiveAntagonist(REFERENCE, pick(RATIO_VALUES, state.ratio)), reference: REFERENCE };
  }
  if (state.type === 'irreversible') {
    return { current: withIrreversibleAntagonist(REFERENCE, Number(state.blocked) / 100), reference: REFERENCE };
  }
  return { current: REFERENCE, reference: REFERENCE };
}

function describe(mode: EffectCurveMode, state: DiagramState, current: HillParams, t: Strings): string {
  const d = t.effectCurve.describe;
  const n = numberFormatter(t.locale);
  const small = significantFormatter(t.locale);
  const values = { emax: n(current.emax), ec50: small(current.ec50), hill: n(current.hill) };

  if (mode === 'shape') {
    const c = pick(PROBE_VALUES, state.c);
    const parts = [fill(d.shape, { ...values, c: small(c), effect: n(hillEffect(c, current)) })];
    if (current.ec50 < REFERENCE.ec50) parts.push(d.ec50Lower);
    if (current.ec50 > REFERENCE.ec50) parts.push(d.ec50Higher);
    if (current.emax < REFERENCE.emax) parts.push(d.emaxLower);
    if (current.hill > REFERENCE.hill) parts.push(d.hillHigher);
    if (current.hill < REFERENCE.hill) parts.push(d.hillLower);
    return parts.join(' ');
  }
  if (mode === 'agonist') {
    const alpha = Number(state.alpha);
    const kind = { full: d.kindFull, partial: d.kindPartial, antagonist: d.kindAntagonist }[agonistClass(alpha)];
    const affinity =
      current.ec50 === REFERENCE.ec50 ? d.affinitySame : current.ec50 < REFERENCE.ec50 ? d.affinityHigher : d.affinityLower;
    return [fill(d.agonist, { alpha: n(alpha), kind, emax: values.emax }), fill(affinity, values)].join(' ');
  }
  if (state.type === 'competitive') {
    return fill(d.competitive, { ...values, ratio: n(pick(RATIO_VALUES, state.ratio)) });
  }
  if (state.type === 'irreversible') return fill(d.irreversible, { ...values, blocked: n(Number(state.blocked)) });
  return fill(d.none, values);
}

export function effectCurveView(mode: EffectCurveMode, state: DiagramState, t: Strings): View {
  const { current, reference } = curvesFor(mode, state);
  const n = numberFormatter(t.locale);
  const small = significantFormatter(t.locale);
  const unit = (value: number): string =>
    fill(t.units.withUnit, { value: small(value), unit: t.units.concentration });
  const bottom = y(0);
  const hasCurve = current.emax > 0;
  const half = current.emax / 2;

  const view: View = {
    paths: { curve: curvePath(current), reference: curvePath(reference) },
    texts: {},
    attrs: {
      plateau: { x1: x(X_DOMAIN[0]), x2: x(X_DOMAIN[1]), y1: y(current.emax), y2: y(current.emax) },
      ec50drop: { x1: x(current.ec50), x2: x(current.ec50), y1: y(half), y2: bottom },
      ec50level: { x1: x(X_DOMAIN[0]), x2: x(current.ec50), y1: y(half), y2: y(half) },
      ec50dot: { cx: x(current.ec50), cy: y(half) },
    },
    shown: { ec50: hasCurve, probe: mode === 'shape' },
    description: describe(mode, state, current, t),
  };

  if (mode === 'shape') {
    const c = pick(PROBE_VALUES, state.c);
    const px = x(c);
    const py = y(hillEffect(c, current));
    view.attrs.probeLine = { x1: px, x2: px, y1: py, y2: bottom };
    view.attrs.probeDot = { transform: `translate(${px.toFixed(1)} ${py.toFixed(1)})` };
    view.texts.emax = `${n(current.emax)} ${t.units.percent}`;
    view.texts.ec50 = unit(current.ec50);
    view.texts.hill = n(current.hill);
    view.texts.c = unit(c);
  } else if (mode === 'agonist') {
    view.texts.alpha = n(Number(state.alpha));
    view.texts.ec50b = unit(current.ec50);
  } else {
    view.texts.ratio = fill(t.units.times, { value: n(pick(RATIO_VALUES, state.ratio)) });
    view.texts.blocked = `${n(Number(state.blocked))} ${t.units.percent}`;
    view.shown.ratio = state.type === 'competitive';
    view.shown.blocked = state.type === 'irreversible';
  }
  return view;
}
