// Shapes shared by the pictogram files (src/components/Scene*.astro): each helper returns
// paths with a style class of src/styles/diagrams.css. Pure geometry, no wording.
// A pictogram is 240 wide and 150 high.

/** One drawn path: its style class and its outline. */
export interface Shape {
  c: string;
  d: string;
}

/** A pictogram in two states. */
export interface Picture {
  /** Drawn in both states. */
  base: Shape[];
  off: Shape[];
  on: Shape[];
}

export const r = (v: number): number => Math.round(v * 10) / 10;
export const shape = (c: string, d: string): Shape => ({ c, d });

export const ellipse = (cx: number, cy: number, rx: number, ry: number): string =>
  `M${r(cx - rx)} ${cy}a${rx} ${ry} 0 1 0 ${r(rx * 2)} 0a${rx} ${ry} 0 1 0 ${r(-rx * 2)} 0z`;

/** A rectangle with rounded corners. */
export const box = (x: number, y: number, w: number, h: number, q = 0): string =>
  q === 0
    ? `M${x} ${y}h${w}v${h}h${-w}z`
    : `M${x + q} ${y}h${w - 2 * q}q${q} 0 ${q} ${q}v${h - 2 * q}q0 ${q} ${-q} ${q}h${-(w - 2 * q)}q${-q} 0 ${-q} ${-q}v${-(h - 2 * q)}q0 ${-q} ${q} ${-q}z`;

/** A straight arrow from one point to another. */
export function arrow(x1: number, y1: number, x2: number, y2: number): Shape {
  const length = Math.hypot(x2 - x1, y2 - y1);
  const ux = (x2 - x1) / length;
  const uy = (y2 - y1) / length;
  const bx = x2 - 9 * ux;
  const by = y2 - 9 * uy;
  return shape(
    'arrow',
    `M${x1} ${y1}L${x2} ${y2}M${r(bx - 6 * uy)} ${r(by + 6 * ux)}L${x2} ${y2}L${r(bx + 6 * uy)} ${r(by - 6 * ux)}`,
  );
}

/** The active substance: a capsule in two halves, with a light streak. Its corner is (x, y); it is 26 by 14. */
export function pill(x: number, y: number, extra = ''): Shape[] {
  const k = extra ? ` ${extra}` : '';
  return [
    shape(`drug${k}`, `M${x + 7} ${y}h12a7 7 0 0 1 0 14h-12a7 7 0 0 1 0 -14z`),
    shape(`drug-half${k}`, `M${x + 13} ${y}h6a7 7 0 0 1 0 14h-6z`),
    shape(`shine${k}`, `M${x + 7} ${r(y + 3.6)}h11`),
  ];
}

/** The same substance once transformed: the capsule carries a square. */
export const metabolite = (x: number, y: number): Shape[] => [...pill(x, y), shape('substrate', box(x + 26, y + 2, 10, 10))];

/** Another molecule: a square with soft corners, 18 wide. */
export const square = (x: number, y: number): Shape => shape('substrate', box(x, y, 18, 18, 3));

/** A red blood cell seen at an angle: a disc with its hollow. */
export const redCell = (x: number, y: number): Shape[] => [
  shape('red-cell', ellipse(x, y, 6, 4)),
  shape('red-cell-core', ellipse(x, y, 2.8, 1.6)),
];

/** A blood vessel across the picture, between two heights, with its red cells. */
export function capillary(top: number, bottom: number, cells: [number, number][]): Shape[] {
  return [
    shape('plasma', `M-2 ${top}H242V${bottom}H-2z`),
    shape('vessel-wall', `M-2 ${top}H242M-2 ${bottom}H242`),
    ...cells.flatMap(([x, y]) => redCell(x, y)),
  ];
}

/**
 * The digestive wall, from the inside of the tube (above) to the blood (below): the lumen, a
 * row of tall cells with a brush border, the tissue under them, and a capillary.
 */
export function wall(top: number, bottom: number, cells: [number, number][]): Shape[] {
  const WIDTH = 19;
  const columns = Array.from({ length: 13 }, (_, i) => -4 + i * WIDTH);
  const vesselTop = bottom + 10;
  return [
    shape('lumen', `M-2 -2H242V${top}H-2z`),
    shape('stroma', `M-2 ${bottom}H242V152H-2z`),
    ...capillary(vesselTop, vesselTop + 42, cells),
    shape('brush', columns.map((x) => [3.5, 7.5, 11.5, 15.5].map((dx) => `M${r(x + dx)} ${top}v-4`).join('')).join('')),
    ...columns.map((x) => shape('epithelium', `M${x} ${bottom}V${top + 5}q0 -5 5 -5h${WIDTH - 10}q5 0 5 5V${bottom}z`)),
    ...columns.map((x) => shape('cell-nucleus', ellipse(x + WIDTH / 2, bottom - 7, 4.6, 3.4))),
  ];
}

/** Drops of urine or sweat. */
export const drops = (list: [number, number][]): Shape[] =>
  list.map(([x, y]) => shape('pain-drop', `M${x} ${y - 7}q6 8 0 12q-6 -4 0 -12z`));

export type VesselWidth = 'wide' | 'narrow' | 'thin';

/**
 * The filter of the kidney: the vessel that arrives is on the left, the one that leaves on the
 * right. Without a width for the first, that vessel is not drawn.
 */
export function glomerulus(arriving: VesselWidth | null, leaving: VesselWidth): Shape[] {
  const vessel = (d: string, width: VesselWidth): Shape[] => [
    shape(`pain-vessel-edge pain-${width}`, d),
    shape(`pain-vessel pain-${width}`, d),
  ];
  return [
    shape('urine', 'M64 62Q64 18 120 18Q176 18 176 62Q176 96 134 104V152H106V104Q64 96 64 62Z'),
    shape('filter-edge', 'M64 62Q64 18 120 18Q176 18 176 62Q176 96 134 104V152M106 152V104Q64 96 64 62'),
    ...(arriving ? vessel('M-2 62H90', arriving) : []),
    ...vessel('M242 62H150', leaving),
    shape('pain-tuft', 'M92 62q-6 -26 14 -26q14 0 14 12q0 -14 16 -12q18 2 12 26q4 24 -14 24q-14 0 -14 -12q0 14 -14 12q-18 -2 -14 -24z'),
    shape('pain-fold', 'M104 46q12 6 4 16t6 18M136 46q-12 6 -4 16t-6 18'),
  ];
}

// People, paper and boxes, shared by every pictogram file. Their classes (p-…) are styled in
// src/styles/scene-people.css. What tells two people apart (a stethoscope, a cross, a badge)
// is drawn by the file that needs it, at chest().

export interface PersonOptions {
  /** A coat that opens on a V; otherwise a top with a round neck. */
  coat?: boolean;
  /** The class of the clothing, when it is not p-coat or p-shirt. */
  cloth?: string;
  /** Scale; 1 is 34 wide and 50 high, head included. */
  k?: number;
  /** How far down the body goes, for someone standing behind a counter. */
  to?: number;
  /** Long hair. */
  long?: boolean;
}

/** A person, head and shoulders; (x, y) is the centre of the head. */
export function person(x: number, y: number, options: PersonOptions = {}): Shape[] {
  const k = options.k ?? 1;
  const X = (v: number): number => r(x + v * k);
  const Y = (v: number): number => r(y + v * k);
  const L = (v: number): number => r(v * k);
  const coat = options.coat ?? false;
  const to = options.to ?? Y(40);
  const standing = to > Y(46);
  return [
    ...(options.long ? [shape('p-hair', `M${X(-11.5)} ${Y(14)}V${Y(-1)}a${L(11.5)} ${L(11.5)} 0 0 1 ${L(23)} 0V${Y(14)}z`)] : []),
    shape(options.cloth ?? (coat ? 'p-coat' : 'p-shirt'), `M${X(-17)} ${to}V${Y(31)}q0 ${L(-13)} ${L(17)} ${L(-13)}q${L(17)} 0 ${L(17)} ${L(13)}V${to}z`),
    shape('p-skin', `M${X(-3.5)} ${Y(7)}h${L(7)}v${L(11.5)}q${L(-3.5)} ${L(3.5)} ${L(-7)} 0z`),
    shape(
      'p-line',
      coat ? `M${X(-6.5)} ${Y(18.6)}L${X(0)} ${Y(28)}L${X(6.5)} ${Y(18.6)}M${X(0)} ${Y(28)}V${to}` : `M${X(-5.5)} ${Y(18.8)}q${L(5.5)} ${L(5.5)} ${L(11)} 0`,
    ),
    ...(standing ? [shape('p-line', `M${X(-11)} ${Y(38)}V${to}M${X(11)} ${Y(38)}V${to}`)] : []),
    shape('p-skin', ellipse(x, y, L(9.5), L(9.5))),
    shape('p-hair', `M${X(-9.5)} ${Y(-1)}a${L(9.5)} ${L(9.5)} 0 0 1 ${L(19)} 0q${L(-2)} ${L(-4.5)} ${L(-9.5)} ${L(-4.5)}q${L(-7.5)} 0 ${L(-9.5)} ${L(4.5)}z`),
  ];
}

/** Where to draw what tells a person apart: on the chest, to the right (1) or the left (-1). */
export const chest = (x: number, y: number, k = 1, side: 1 | -1 = 1): [number, number] => [r(x + side * 9 * k), r(y + 32 * k)];

const personOutline = (x: number, y: number, k: number): string =>
  `${ellipse(x, y, r(9.5 * k), r(9.5 * k))}M${r(x - 17 * k)} ${r(y + 40 * k)}v${r(-9 * k)}q0 ${r(-13 * k)} ${r(17 * k)} ${r(-13 * k)}q${r(17 * k)} 0 ${r(17 * k)} ${r(13 * k)}v${r(9 * k)}z`;

/** The place of a person who is not there: an outline in dashes. */
export const personGhost = (x: number, y: number, k = 1): Shape => shape('p-ghost', personOutline(x, y, k));

/** A person as one plain shape, for a crowd or a count; `c` is its class. */
export const figure = (x: number, y: number, c = 'p-figure', k = 1): Shape => shape(c, personOutline(x, y, k));

export interface SheetOptions {
  /** How many written lines. */
  lines?: number;
  /** Where the lines stop, as a share of the height. */
  until?: number;
  /** A signature at the bottom right. */
  sign?: boolean;
}

const sheetFold = (w: number): number => r(Math.min(10, w * 0.2));

/** The outline of a sheet with a folded corner, from its top left corner. */
export function sheetOutline(x: number, y: number, w: number, h: number): string {
  const f = sheetFold(w);
  return `M${x + 2} ${y}H${r(x + w - f)}L${x + w} ${r(y + f)}V${y + h - 2}q0 2 -2 2H${x + 2}q-2 0 -2 -2V${y + 2}q0 -2 2 -2z`;
}

/** A handwritten stroke: a signature. */
export const scribble = (x: number, y: number, humps = 4, c = 'p-sign'): Shape => shape(c, `M${x} ${y}q2.5 -8 5 0${'t5 0'.repeat(humps - 1)}`);

const LINE_LENGTHS = [1, 0.72, 0.9, 0.58, 1, 0.7];

/** A sheet of paper: its shadow, its folded corner, written lines and a signature. */
export function sheet(x: number, y: number, w = 54, h = 70, options: SheetOptions = {}): Shape[] {
  const sign = options.sign ?? h >= 40;
  const lines = options.lines ?? 4;
  const until = options.until ?? (sign ? 0.72 : 0.84);
  const f = sheetFold(w);
  const margin = Math.max(4, Math.round(w * 0.14));
  const first = y + f + 5;
  const gap = lines > 1 ? (y + h * until - first) / (lines - 1) : 0;
  const humps = Math.max(2, Math.floor((w * 0.4) / 5));
  return [
    shape('p-paper-shade', sheetOutline(x + 2.5, y + 3, w, h)),
    shape('p-paper', sheetOutline(x, y, w, h)),
    shape('p-fold', `M${r(x + w - f)} ${y}v${r(f - 2)}q0 2 2 2h${r(f - 2)}z`),
    ...Array.from({ length: lines }, (_, i) => shape('p-rule', `M${x + margin} ${r(first + i * gap)}h${r((w - 2 * margin) * (LINE_LENGTHS[i % LINE_LENGTHS.length] ?? 1))}`)),
    ...(sign ? [scribble(r(x + w - margin - humps * 5), y + h - 7, humps)] : []),
  ];
}

/** The place of a sheet that is not there: its outline in dashes. */
export const sheetGhost = (x: number, y: number, w = 54, h = 70): Shape => shape('p-ghost', sheetOutline(x, y, w, h));

export interface CartonOptions {
  /** Width and height of the front face. */
  w?: number;
  h?: number;
  /** The class of the coloured band that tells one medicine from another. */
  band?: string;
  /** A blank label on the face. */
  label?: boolean;
}

/** A carton box of medicine seen from the front, a little from above; (x, y) is the top left of the whole. */
export function carton(x: number, y: number, options: CartonOptions = {}): Shape[] {
  const w = options.w ?? 32;
  const h = options.h ?? 23;
  const d = r(Math.max(4, Math.min(8, w * 0.16)));
  const band = r(Math.max(4, h * 0.22));
  return [
    shape('p-box-top', `M${x} ${r(y + d)}l${d} ${-d}h${w}l${-d} ${d}z`),
    shape('p-box-side', `M${x + w} ${r(y + d)}l${d} ${-d}v${h}l${-d} ${d}z`),
    shape('p-box', box(x, r(y + d), w, h, 1.5)),
    shape(options.band ?? 'p-band', box(x + 1, r(y + d + 1), w - 2, band)),
    ...(options.label === false ? [] : [shape('p-label', box(x + 4, r(y + d + band + 3), w - 8, r(h - band - 6), 1.5))]),
  ];
}

/** The place of a box that is not there: its outline in dashes. */
export function cartonGhost(x: number, y: number, w = 32, h = 23): Shape {
  const d = r(Math.max(4, Math.min(8, w * 0.16)));
  return shape('p-ghost', `M${x} ${r(y + d)}l${d} ${-d}h${w}v${h}l${-d} ${d}h${-w}z`);
}
