// A drug shared between two places, drawn as twenty tokens: bound or free in the plasma
// ("binding"), or plasma and tissues with the volume of distribution that follows ("volume").
import type { Strings } from '../i18n';
import { fill, numberFormatter, significantFormatter, type Control, type DiagramState, type View } from './diagram';
import { logScale } from './plot';

export type PartitionMode = 'binding' | 'volume';
export const PARTITION_MODES: readonly PartitionMode[] = ['binding', 'volume'];

export const TOKENS = 20;
export const COLUMNS = 5;
/** Picture: two zones side by side, each a grid of slots. */
export const PICTURE = { width: 440, height: 190, slot: 40, firstX: 30, firstY: 35, zoneShift: 220 } as const;

/** Above this share, the lesson's source calls a drug strongly bound. */
export const STRONGLY_BOUND = 75;
/** Fictitious two-box body: the plasma, and everything else. */
export const PLASMA_LITRES = 4;
export const BODY_WATER_LITRES = 40;

export const TOTALS = [2, 5, 10, 20];
export const DOSES = [60, 120, 240, 480];
export const TISSUE_SHARES = [0, 50, 75, 90, 95, 97, 98, 99];

export const VD_AXIS = { domain: [1, 1000] as const, left: 30, right: 410, ticks: [1, 10, 100, 1000] };
export const vdPosition = logScale(VD_AXIS.domain, [VD_AXIS.left, VD_AXIS.right]);

export const CONTROLS: Record<PartitionMode, readonly Control[]> = {
  binding: [
    { kind: 'range', name: 'bound', min: 0, max: 100, step: 5 },
    { kind: 'range', name: 'total', min: 0, max: TOTALS.length - 1, step: 1 },
  ],
  volume: [
    { kind: 'range', name: 'share', min: 0, max: TISSUE_SHARES.length - 1, step: 1 },
    { kind: 'range', name: 'dose', min: 0, max: DOSES.length - 1, step: 1 },
  ],
};

export const DEFAULTS: Record<PartitionMode, DiagramState> = {
  binding: { bound: 50, total: TOTALS.indexOf(10) },
  volume: { share: TISSUE_SHARES.indexOf(50), dose: DOSES.indexOf(240) },
};

function pick(values: readonly number[], index: number | string | undefined): number {
  const value = values[Number(index)];
  if (value === undefined) throw new RangeError(`No value at position ${index}`);
  return value;
}

export function slotPosition(index: number): { x: number; y: number } {
  return {
    x: PICTURE.firstX + (index % COLUMNS) * PICTURE.slot,
    y: PICTURE.firstY + Math.floor(index / COLUMNS) * PICTURE.slot,
  };
}

/** How many of the twenty tokens stand for a share, never hiding a share that is not zero. */
export function tokensFor(sharePercent: number): number {
  if (sharePercent <= 0) return 0;
  if (sharePercent >= 100) return TOKENS;
  return Math.min(TOKENS - 1, Math.max(1, Math.round((sharePercent / 100) * TOKENS)));
}

export interface Binding {
  boundPercent: number;
  total: number;
  bound: number;
  free: number;
}

export function bindingOf(state: DiagramState): Binding {
  const boundPercent = Number(state.bound);
  const total = pick(TOTALS, state.total);
  const bound = (total * boundPercent) / 100;
  return { boundPercent, total, bound, free: total - bound };
}

export interface Volume {
  dose: number;
  tissuePercent: number;
  inPlasma: number;
  concentration: number;
  vd: number;
}

/** Just after an intravenous dose, before any elimination. Vd = dose / C. */
export function volumeOf(state: DiagramState): Volume {
  const dose = pick(DOSES, state.dose);
  const tissuePercent = pick(TISSUE_SHARES, state.share);
  const inPlasma = (dose * (100 - tissuePercent)) / 100;
  const concentration = inPlasma / PLASMA_LITRES;
  return { dose, tissuePercent, inPlasma, concentration, vd: dose / concentration };
}

/** Tokens in the left zone come first; the others slide to the right zone. */
function tokenAttrs(leftCount: number): View['attrs'] {
  const attrs: View['attrs'] = {};
  for (let i = 0; i < TOKENS; i += 1) {
    const { x, y } = slotPosition(i);
    attrs[`token${i}`] = { transform: `translate(${x + (i < leftCount ? 0 : PICTURE.zoneShift)} ${y})` };
  }
  return attrs;
}

export function partitionView(mode: PartitionMode, state: DiagramState, t: Strings): View {
  const n = numberFormatter(t.locale);
  const small = significantFormatter(t.locale, 3);
  const p = t.partition;
  const unit = (value: number, name: string): string => fill(t.units.withUnit, { value: small(value), unit: name });

  if (mode === 'binding') {
    const b = bindingOf(state);
    const values = { bound: n(b.boundPercent), total: small(b.total), boundC: small(b.bound), freeC: small(b.free) };
    const parts = [fill(p.describe.binding, values)];
    if (b.boundPercent > STRONGLY_BOUND) parts.push(fill(p.describe.strong, { limit: n(STRONGLY_BOUND) }));
    return {
      paths: {},
      texts: {
        bound: `${n(b.boundPercent)} ${t.units.percent}`,
        total: unit(b.total, t.units.concentration),
        outTotal: unit(b.total, t.units.concentration),
        outBound: unit(b.bound, t.units.concentration),
        outFree: unit(b.free, t.units.concentration),
      },
      attrs: tokenAttrs(tokensFor(b.boundPercent)),
      shown: {},
      description: parts.join(' '),
    };
  }

  const v = volumeOf(state);
  const values = {
    dose: n(v.dose),
    share: n(v.tissuePercent),
    inPlasma: small(v.inPlasma),
    plasma: n(PLASMA_LITRES),
    c: small(v.concentration),
    vd: small(v.vd),
    water: n(BODY_WATER_LITRES),
  };
  const parts = [fill(p.describe.volume, values)];
  // A volume equal to a landmark does not exceed it: compare with a small margin.
  const above = (litres: number): boolean => v.vd > litres * 1.001;
  if (above(BODY_WATER_LITRES)) parts.push(fill(p.describe.beyondWater, values));
  else if (above(PLASMA_LITRES)) parts.push(fill(p.describe.beyondPlasma, values));
  else parts.push(fill(p.describe.plasmaOnly, values));
  const view: View = {
    paths: {},
    texts: {
      share: `${n(v.tissuePercent)} ${t.units.percent}`,
      dose: unit(v.dose, t.units.dose),
      outPlasma: unit(v.inPlasma, t.units.dose),
      outConcentration: unit(v.concentration, t.units.concentration),
      outVd: unit(v.vd, t.units.litres),
    },
    attrs: tokenAttrs(TOKENS - tokensFor(v.tissuePercent)),
    shown: {},
    description: parts.join(' '),
  };
  view.attrs.vdMark = { transform: `translate(${vdPosition(v.vd).toFixed(1)} 0)` };
  return view;
}
