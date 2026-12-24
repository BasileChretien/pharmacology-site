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
