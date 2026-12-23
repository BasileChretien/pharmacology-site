// Two ways to read the result of a fictitious trial that counts an unwanted event.
// riskView: the same relative reduction on different starting risks, person by person.
// intervalView: the observed difference with its 95 % confidence interval, for trials of
// different sizes, against "no difference" and against a threshold of clinical relevance.
import type { Strings } from '../i18n';
import { fill, numberFormatter, type Control, type DiagramState, type View } from './diagram';
import { linearScale, xRange, type Frame } from './plot';

const pick = (list: readonly number[], position: number | string | undefined): number => {
  const value = list[Number(position)];
  if (value === undefined) throw new RangeError('Unknown position of a control');
  return value;
};
const slider = (name: string, list: readonly number[]): Control => ({ kind: 'range', name, min: 0, max: list.length - 1, step: 1 });

// ---------------------------------------------------------------- Risk in 100 people
/** Events in 100 people without the treatment. */
export const BASELINES = [4, 8, 20, 40];
/** Relative risk reduction, in percent. Every pair gives whole people. */
export const REDUCTIONS = [25, 50, 75];
export const PEOPLE = 100;
export const RISK_CONTROLS: readonly Control[] = [slider('baseline', BASELINES), slider('reduction', REDUCTIONS)];
export const RISK_DEFAULTS: DiagramState = { baseline: BASELINES.indexOf(40), reduction: REDUCTIONS.indexOf(50) };

const COLUMNS = 20;
const STEP = 21;
const RADIUS = 7.5;
export const RISK_FRAME = { width: 440, height: 124 };

export interface Counts {
  baseline: number;
  reduction: number;
  /** Events in 100 treated people. */
  treated: number;
  /** People spared by the treatment: also the absolute reduction, in points. */
  spared: number;
  /** People who would have had no event anyway. */
  free: number;
  nnt: number;
}

export function countsOf(state: DiagramState): Counts {
  const baseline = pick(BASELINES, state.baseline);
  const reduction = pick(REDUCTIONS, state.reduction);
  const spared = (baseline * reduction) / 100;
  return { baseline, reduction, treated: baseline - spared, spared, free: PEOPLE - baseline, nnt: Math.ceil(PEOPLE / spared) };
}

/** Discs for the people from one rank to another, in rows. */
function people(from: number, to: number): string {
  return Array.from({ length: to - from }, (_, i) => {
    const rank = from + i;
    const x = 20 + (rank % COLUMNS) * STEP - RADIUS;
    const y = 20 + Math.floor(rank / COLUMNS) * STEP;
    return `M${x} ${y}a${RADIUS} ${RADIUS} 0 1 0 ${2 * RADIUS} 0a${RADIUS} ${RADIUS} 0 1 0 ${-2 * RADIUS} 0z`;
  }).join('');
}

export function riskView(state: DiagramState, t: Strings): View {
  const n = numberFormatter(t.locale);
  const c = countsOf(state);
  const percent = (value: number): string => fill(t.units.withUnit, { value: n(value), unit: t.units.percent });
  const values = {
    baseline: n(c.baseline),
    reduction: n(c.reduction),
    treated: n(c.treated),
    spared: n(c.spared),
    free: n(c.free),
    unchanged: n(PEOPLE - c.spared),
    nnt: n(c.nnt),
  };
  return {
    paths: {
      event: people(0, c.treated),
      spared: people(c.treated, c.baseline),
      free: people(c.baseline, PEOPLE),
    },
    texts: {
      baseline: percent(c.baseline),
      reduction: percent(c.reduction),
      outTreated: percent(c.treated),
      outRelative: percent(c.reduction),
      outAbsolute: fill(t.riskGrid.points, { value: values.spared }),
      outNnt: values.nnt,
    },
    attrs: {},
    shown: {},
    description: fill(t.riskGrid.describe, values),
  };
}

// ---------------------------------------------------------------- Confidence interval of a difference
/** People in each of the two groups. */
export const SIZES = [50, 200, 1000, 5000];
/** Observed absolute reduction, in points. */
export const EFFECTS = [2, 6, 10];
/** Events in 100 people of the control group. */
export const CONTROL_RISK = 20;
/** Fictitious threshold of a reduction that matters to patients, in points. */
export const RELEVANCE = 5;
const Z = 1.96;
export const INTERVAL_CONTROLS: readonly Control[] = [slider('size', SIZES), slider('effect', EFFECTS)];
export const INTERVAL_DEFAULTS: DiagramState = { size: 0, effect: EFFECTS.indexOf(10) };
export const INTERVAL_FRAME: Frame = { width: 440, height: 150, left: 16, right: 16, top: 12, bottom: 34 };
export const DIFFERENCE_TICKS = [-20, -10, 0, 10, 20, 30];
export const differencePosition = linearScale([-20, 30], xRange(INTERVAL_FRAME));

export type Verdict = 'unsure' | 'small' | 'possible' | 'relevant';

export interface Difference {
  size: number;
  effect: number;
  low: number;
  high: number;
  verdict: Verdict;
}

export function differenceOf(state: DiagramState): Difference {
  const size = pick(SIZES, state.size);
  const effect = pick(EFFECTS, state.effect);
  const variance = (p: number): number => (p * (1 - p)) / size;
  const half = 100 * Z * Math.sqrt(variance(CONTROL_RISK / 100) + variance((CONTROL_RISK - effect) / 100));
  const low = effect - half;
  const high = effect + half;
  const verdict: Verdict = low <= 0 ? 'unsure' : high < RELEVANCE ? 'small' : low >= RELEVANCE ? 'relevant' : 'possible';
  return { size, effect, low, high, verdict };
}

export function intervalView(state: DiagramState, t: Strings): View {
  const n = numberFormatter(t.locale);
  const d = differenceOf(state);
  const w = t.trialInterval;
  const values = {
    size: n(d.size),
    effect: n(d.effect),
    treated: n(CONTROL_RISK - d.effect),
    control: n(CONTROL_RISK),
    low: n(d.low),
    high: n(d.high),
    relevance: n(RELEVANCE),
  };
  const y = (INTERVAL_FRAME.top + INTERVAL_FRAME.height - INTERVAL_FRAME.bottom) / 2;
  const [a, b] = [differencePosition(d.low), differencePosition(d.high)];
  return {
    paths: { interval: `M${a} ${y}H${b}M${a} ${y - 12}V${y + 12}M${b} ${y - 12}V${y + 12}` },
    texts: {
      size: values.size,
      effect: fill(w.points, { value: values.effect }),
      outEffect: fill(w.points, { value: values.effect }),
      outInterval: fill(w.range, values),
    },
    attrs: { point: { cx: differencePosition(d.effect), cy: y } },
    shown: {},
    description: `${fill(w.describe, values)} ${fill(w.verdicts[d.verdict], values)}`,
  };
}
