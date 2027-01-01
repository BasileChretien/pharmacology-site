// Geometry of a small chart: scales and paths. No wording, no DOM.

export interface Frame {
  width: number;
  height: number;
  left: number;
  right: number;
  top: number;
  bottom: number;
}

export type Scale = (value: number) => number;

export interface Point {
  x: number;
  y: number;
}

function requireSpan(domain: readonly [number, number]): void {
  if (!(domain[1] > domain[0])) {
    throw new RangeError(`A scale needs an increasing domain, got ${domain[0]} to ${domain[1]}`);
  }
}

/** Linear scale; values outside the domain are clamped to its ends. */
export function linearScale(domain: readonly [number, number], range: readonly [number, number]): Scale {
  requireSpan(domain);
  return (value) => {
    const share = (Math.min(domain[1], Math.max(domain[0], value)) - domain[0]) / (domain[1] - domain[0]);
    return range[0] + share * (range[1] - range[0]);
  };
}

/** Base-10 logarithmic scale; values outside the domain are clamped to its ends. */
export function logScale(domain: readonly [number, number], range: readonly [number, number]): Scale {
  if (!(domain[0] > 0)) throw new RangeError(`A log scale needs a positive domain, got ${domain[0]}`);
  const linear = linearScale([Math.log10(domain[0]), Math.log10(domain[1])], range);
  return (value) => linear(Math.log10(Math.max(value, domain[0])));
}

export function xRange(frame: Frame): [number, number] {
  return [frame.left, frame.width - frame.right];
}

/** Top of the range is the largest value: SVG's y axis points down. */
export function yRange(frame: Frame): [number, number] {
  return [frame.height - frame.bottom, frame.top];
}

/** Evenly spaced values, ends included; evenly spaced on a log axis when "log" is set. */
export function samples(from: number, to: number, count: number, log = false): number[] {
  if (!Number.isInteger(count) || count < 2) {
    throw new RangeError(`Count must be an integer of at least 2, got ${count}`);
  }
  const a = log ? Math.log10(from) : from;
  const b = log ? Math.log10(to) : to;
  return Array.from({ length: count }, (_, i) => {
    const v = a + ((b - a) * i) / (count - 1);
    return log ? 10 ** v : v;
  });
}

export function linePath(points: readonly Point[]): string {
  return points.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
}

/** The closed shape between a line path and a baseline, across the x span of the path. */
export function areaUnder(path: string, from: number, to: number, base: number): string {
  return `${path} L${to.toFixed(1)},${base.toFixed(1)} L${from.toFixed(1)},${base.toFixed(1)} Z`;
}

/** The path of y = f(x) across the given x values. */
export function functionPath(xs: readonly number[], f: (x: number) => number, x: Scale, y: Scale): string {
  return linePath(xs.map((value) => ({ x: x(value), y: y(f(value)) })));
}
