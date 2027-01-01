// Plasma concentration falling after an intravenous dose of a fictitious drug:
// one compartment (one movement) or two (distribution, then elimination).
import type { Strings } from '../i18n';
import { fill, numberFormatter, type Control, type DiagramState, type View } from './diagram';
import { areaUnder, functionPath, linearScale, samples, xRange, yRange, type Frame } from './plot';

export const FRAME: Frame = { width: 440, height: 270, left: 44, right: 14, top: 14, bottom: 34 };
export const DURATION = 12;
export const C_AXIS_MAX = 10;
export const T_TICKS = [0, 2, 4, 6, 8, 10, 12];
export const C_TICKS = [0, 2.5, 5, 7.5, 10];

/** C(t) = A × e^(−α×t) + B × e^(−β×t); with one compartment, only the slow term, from 10 mg/L. */
export const TWO = { a: 6, alpha: 2, b: 4, beta: 0.15 } as const;
export const ONE = { c0: 10, k: 0.15 } as const;
/** In this picture the distribution phase ends when the fast term is this share of the total. */
export const FAST_TERM_LIMIT = 0.05;

export const CONTROLS: readonly Control[] = [
  { kind: 'choice', name: 'model', options: ['one', 'two'] },
  { kind: 'range', name: 't', min: 0, max: DURATION, step: 0.25 },
];
export const DEFAULTS: DiagramState = { model: 'two', t: 0.5 };

export const xPosition = linearScale([0, DURATION], xRange(FRAME));
export const yPosition = linearScale([0, C_AXIS_MAX], yRange(FRAME));
const TS = samples(0, DURATION, 193);

export function concentration(model: string, t: number): number {
  if (t < 0) return 0;
  if (model === 'one') return ONE.c0 * Math.exp(-ONE.k * t);
  return TWO.a * Math.exp(-TWO.alpha * t) + TWO.b * Math.exp(-TWO.beta * t);
}

/** Share of the concentration that the fast (distribution) term still gives at time t. */
export function fastShare(t: number): number {
  const fast = TWO.a * Math.exp(-TWO.alpha * t);
  return fast / (fast + TWO.b * Math.exp(-TWO.beta * t));
}

/** End of the distribution phase as drawn, found by bisection. */
export function distributionEnd(): number {
  let low = 0;
  let high = DURATION;
  for (let i = 0; i < 40; i += 1) {
    const middle = (low + high) / 2;
    if (fastShare(middle) > FAST_TERM_LIMIT) low = middle;
    else high = middle;
  }
  return (low + high) / 2;
}

export function declineView(state: DiagramState, t: Strings): View {
  const n2 = numberFormatter(t.locale, 2);
  const model = String(state.model);
  const time = Number(state.t);
  const c = concentration(model, time);
  const end = distributionEnd();
  const px = xPosition(time);
  const d = t.decline.describe;
  const values = { t: n2(time), c: n2(c) };
  const description =
    model === 'one'
      ? fill(d.one, values)
      : [fill(d.two, values), time < end ? d.distribution : d.elimination].join(' ');

  const curve = functionPath(TS, (at) => concentration(model, at), xPosition, yPosition);

  return {
    paths: { curve, area: areaUnder(curve, xPosition(0), xPosition(DURATION), yPosition(0)) },
    texts: { t: fill(t.units.withUnit, { value: n2(time), unit: t.units.hours }) },
    attrs: {
      band: { x: xPosition(0), width: xPosition(end) - xPosition(0), y: FRAME.top, height: yPosition(0) - FRAME.top },
      cursor: { x1: px, x2: px, y1: FRAME.top, y2: yPosition(0) },
      dot: { cx: px, cy: yPosition(c) },
    },
    shown: { band: model === 'two' },
    description,
  };
}
