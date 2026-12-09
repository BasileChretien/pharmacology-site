// What is left of an oral dose at each step before the general circulation: incomplete
// absorption, then first pass through the gut wall, then through the liver. Fictitious drug.
import type { Strings } from '../i18n';
import { fill, numberFormatter, type Control, type DiagramState, type View } from './diagram';
import { linearScale, yRange, type Frame } from './plot';

export const DOSE = 100;
export const FRAME: Frame = { width: 440, height: 250, left: 44, right: 14, top: 14, bottom: 34 };
export const AMOUNT_TICKS = [0, 25, 50, 75, 100];
export const STAGES = 4;
/** A first pass that removes at least this share of what was absorbed is called large. */
export const LARGE_FIRST_PASS = 0.5;

export const CONTROLS: readonly Control[] = [
  { kind: 'range', name: 'absorbed', min: 20, max: 100, step: 10 },
  { kind: 'range', name: 'gut', min: 0, max: 80, step: 10 },
  { kind: 'range', name: 'liver', min: 0, max: 90, step: 10 },
];
export const DEFAULTS: DiagramState = { absorbed: 80, gut: 20, liver: 50 };

export const yPosition = linearScale([0, DOSE], yRange(FRAME));
const BAR_WIDTH = 56;
const SLOT = (FRAME.width - FRAME.left - FRAME.right) / STAGES;
export const barX = (i: number): number => FRAME.left + i * SLOT + (SLOT - BAR_WIDTH) / 2;
export const barCentre = (i: number): number => barX(i) + BAR_WIDTH / 2;

export interface Passage {
  /** Amount still intact at each stage: swallowed, absorbed, after the gut wall, after the liver. */
  amounts: [number, number, number, number];
  gutLost: number;
  liverLost: number;
  /** Bioavailability, 0 to 1. */
  f: number;
  large: boolean;
}

export function passageOf(state: DiagramState): Passage {
  const absorbed = (DOSE * Number(state.absorbed)) / 100;
  const afterGut = absorbed * (1 - Number(state.gut) / 100);
  const afterLiver = afterGut * (1 - Number(state.liver) / 100);
  return {
    amounts: [DOSE, absorbed, afterGut, afterLiver],
    gutLost: absorbed - afterGut,
    liverLost: afterGut - afterLiver,
    f: afterLiver / DOSE,
    large: absorbed - afterLiver >= LARGE_FIRST_PASS * absorbed,
  };
}

export function firstPassView(state: DiagramState, t: Strings): View {
  const n = numberFormatter(t.locale);
  const p = passageOf(state);
  const percent = (value: number): string => fill(t.units.withUnit, { value: n(value), unit: t.units.percent });
  const mg = (value: number): string => fill(t.units.withUnit, { value: n(value), unit: t.units.dose });
  const d = t.firstPass.describe;
  const parts = [
    fill(d.main, {
      dose: n(DOSE),
      absorbed: n(p.amounts[1]),
      gutLost: n(p.gutLost),
      liverLost: n(p.liverLost),
      reach: n(p.amounts[3]),
      f: n(100 * p.f),
    }),
  ];
  if (p.large) parts.push(d.large);
  if (p.gutLost === 0 && p.liverLost === 0) parts.push(d.none);

  const view: View = {
    paths: {},
    texts: {
      absorbed: percent(Number(state.absorbed)),
      gut: percent(Number(state.gut)),
      liver: percent(Number(state.liver)),
      outAbsorbed: mg(p.amounts[1]),
      outGut: mg(p.amounts[2]),
      outReach: mg(p.amounts[3]),
      outF: percent(100 * p.f),
    },
    attrs: {},
    shown: {},
    description: parts.join(' '),
  };
  p.amounts.forEach((amount, i) => {
    const top = yPosition(amount);
    view.attrs[`bar${i}`] = { x: barX(i), y: top, width: BAR_WIDTH, height: yPosition(0) - top };
    if (i > 0) {
      const before = yPosition(p.amounts[i - 1] ?? amount);
      view.attrs[`lost${i}`] = { x: barX(i), y: before, width: BAR_WIDTH, height: top - before };
      view.shown[`lost${i}`] = top - before > 0.5;
    }
  });
  return view;
}
