// An enzyme inducer or inhibitor is added to a treatment: activity of the enzyme over the days,
// and the concentration of a drug that this enzyme metabolises. Every number is fictitious
// and the time scale is shortened: real induction can take weeks to peak and to fade. Only the
// contrast comes from the lesson: induction is slow to come and to go, inhibition is quick.
import type { Strings } from '../i18n';
import { fill, numberFormatter, type Control, type DiagramState, type View } from './diagram';
import { functionPath, linearScale, samples, type Frame } from './plot';

export type InteractionKind = 'inducer' | 'inhibitor';

export const DAYS = 14;
export const START_DAY = 2;
/** The inducer is stopped, to show the slow return. The inhibitor is kept to the end. */
export const INDUCER_STOP_DAY = 8;
export const PERCENT_AXIS_MAX = 250;

const LN2 = Math.LN2;
/** Target activity (1 = baseline) and half-times of the change, in days. */
export const MODEL = {
  inducer: { target: 2, onHalfTime: 1.5, offHalfTime: 2 },
  inhibitor: { target: 0.4, onHalfTime: 0.15 },
} as const;

export const FRAME: Frame = { width: 440, height: 344, left: 44, right: 14, top: 14, bottom: 34 };
export const PANELS = { activity: [14, 144], concentration: [180, 310] } as const;
export const DAY_TICKS = [0, 2, 4, 6, 8, 10, 12, 14];
export const PERCENT_TICKS = [0, 100, 200];

export const CONTROLS: readonly Control[] = [
  { kind: 'choice', name: 'kind', options: ['inducer', 'inhibitor'] },
  { kind: 'range', name: 't', min: 0, max: DAYS, step: 0.25 },
];
export const DEFAULTS: DiagramState = { kind: 'inducer', t: 3 };

export const xPosition = linearScale([0, DAYS], [FRAME.left, FRAME.width - FRAME.right]);
export const aPosition = linearScale([0, PERCENT_AXIS_MAX], [PANELS.activity[1], PANELS.activity[0]]);
export const cPosition = linearScale([0, PERCENT_AXIS_MAX], [PANELS.concentration[1], PANELS.concentration[0]]);
const TS = samples(0, DAYS, 281);

function approach(from: number, to: number, halfTime: number, elapsed: number): number {
  return to + (from - to) * Math.exp((-LN2 / halfTime) * elapsed);
}

/** Enzyme activity, 1 being the baseline. */
export function activity(kind: InteractionKind, day: number): number {
  if (day <= START_DAY) return 1;
  if (kind === 'inhibitor') return approach(1, MODEL.inhibitor.target, MODEL.inhibitor.onHalfTime, day - START_DAY);
  const m = MODEL.inducer;
  if (day <= INDUCER_STOP_DAY) return approach(1, m.target, m.onHalfTime, day - START_DAY);
  const atStop = approach(1, m.target, m.onHalfTime, INDUCER_STOP_DAY - START_DAY);
  return approach(atStop, 1, m.offHalfTime, day - INDUCER_STOP_DAY);
}

/** Concentration of the associated drug, in % of its starting level, at an unchanged dose. */
export function associatedConcentration(kind: InteractionKind, day: number): number {
  return 100 / activity(kind, day);
}

export type Phase = 'before' | 'during' | 'after';

export function phaseAt(kind: InteractionKind, day: number): Phase {
  if (day <= START_DAY) return 'before';
  return kind === 'inducer' && day > INDUCER_STOP_DAY ? 'after' : 'during';
}

export function interactionView(state: DiagramState, t: Strings): View {
  const n = numberFormatter(t.locale, 0);
  const n2 = numberFormatter(t.locale, 2);
  const kind: InteractionKind = state.kind === 'inhibitor' ? 'inhibitor' : 'inducer';
  const day = Number(state.t);
  const a = 100 * activity(kind, day);
  const c = associatedConcentration(kind, day);
  const px = xPosition(day);
  const d = t.interaction.describe;
  const values = { start: n(START_DAY), stop: n(INDUCER_STOP_DAY), t: n2(day), a: n(a), c: n(c) };
  const description = [
    fill(d[kind].intro, values),
    fill(d.reading, values),
    fill(d[kind][phaseAt(kind, day)], values),
  ].join(' ');
  const percent = (value: number): string => fill(t.units.withUnit, { value: n(value), unit: t.units.percent });
  const stopX = xPosition(INDUCER_STOP_DAY);

  return {
    paths: {
      activity: functionPath(TS, (at) => 100 * activity(kind, at), xPosition, aPosition),
      concentration: functionPath(TS, (at) => associatedConcentration(kind, at), xPosition, cPosition),
    },
    texts: {
      t: fill(t.interaction.dayValue, { value: n2(day) }),
      outDay: fill(t.interaction.dayValue, { value: n2(day) }),
      outActivity: percent(a),
      outConcentration: percent(c),
    },
    attrs: {
      cursor: { x1: px, x2: px, y1: PANELS.activity[0], y2: PANELS.concentration[1] },
      aDot: { cx: px, cy: aPosition(a) },
      cDot: { cx: px, cy: cPosition(c) },
      stopLine: { x1: stopX, x2: stopX, y1: PANELS.activity[0], y2: PANELS.concentration[1] },
    },
    shown: { stop: kind === 'inducer' },
    description,
  };
}
