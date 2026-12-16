// What remains of the clotting factors that depend on vitamin K once the liver stops making
// them: each one disappears with its own half-life, which is why the effect of a vitamin K
// antagonist takes days to settle.
import type { Strings } from '../i18n';
import { fill, numberFormatter, type Control, type DiagramState, type View } from './diagram';
import { remaining } from './half-life';
import { functionPath, linearScale, samples, xRange, yRange, type Frame } from './plot';

export const FRAME: Frame = { width: 440, height: 270, left: 44, right: 14, top: 14, bottom: 34 };
/** Five days, in hours. */
export const DURATION = 120;
export const T_TICKS = [0, 24, 48, 72, 96, 120];
export const PERCENT_TICKS = [0, 25, 50, 75, 100];

/** Half-lives in hours: factor VII and protein C; factors X and II, between two and three days. */
export const FAST = 6;
export const SLOW: readonly [number, number] = [48, 72];

export const CONTROLS: readonly Control[] = [{ kind: 'range', name: 't', min: 0, max: DURATION, step: 6 }];
export const DEFAULTS: DiagramState = { t: 24 };

export const xPosition = linearScale([0, DURATION], xRange(FRAME));
export const yPosition = linearScale([0, 100], yRange(FRAME));
const TS = samples(0, DURATION, 121);
const curve = (halfLife: number): string => functionPath(TS, (at) => remaining(at, halfLife), xPosition, yPosition);

/** The same curve read from right to left, to close the band between the two slow ones. */
function band(): string {
  const back = [...TS].reverse().map((at) => `L${xPosition(at)} ${yPosition(remaining(at, SLOW[0]))}`);
  return `${curve(SLOW[1])}${back.join('')}Z`;
}

export const CURVES = { fast: curve(FAST), slowLow: curve(SLOW[0]), slowHigh: curve(SLOW[1]), band: band() };

export function factorDeclineView(state: DiagramState, t: Strings): View {
  const n = numberFormatter(t.locale, 0);
  const at = Number(state.t);
  const fast = remaining(at, FAST);
  const low = remaining(at, SLOW[0]);
  const high = remaining(at, SLOW[1]);
  const words = t.factorDecline;
  const percent = (value: number): string => (value > 0 && value < 1 ? words.underOne : fill(words.percent, { value: n(value) }));
  const range = at === 0 ? percent(100) : fill(words.range, { low: n(low), high: n(high) });
  const d = words.describe;
  const stage = at === 0 ? d.start : fast > 10 ? d.early : high > 50 ? d.gap : d.late;
  return {
    paths: {},
    texts: { t: fill(t.units.withUnit, { value: n(at), unit: t.units.hours }), outFast: percent(fast), outSlow: range },
    attrs: {
      cursor: { x1: xPosition(at), x2: xPosition(at) },
      fastMark: { cx: xPosition(at), cy: yPosition(fast) },
      slowMark: { x: xPosition(at) - 5, width: 10, y: yPosition(high) - 3, height: yPosition(low) - yPosition(high) + 6 },
    },
    shown: {},
    description: `${fill(d.main, { t: n(at), fast: percent(fast), slow: range })} ${stage}`,
  };
}
