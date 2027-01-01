import { describe, expect, it } from 'vitest';
import { areaUnder, functionPath, linePath, linearScale, logScale, samples, xRange, yRange } from '../src/lib/plot';

const frame = { width: 400, height: 300, left: 40, right: 10, top: 10, bottom: 30 };

describe('scales', () => {
  it('map a domain onto a range and clamp outside it', () => {
    const x = linearScale([0, 10], xRange(frame));
    expect(x(0)).toBe(40);
    expect(x(10)).toBe(390);
    expect(x(5)).toBe(215);
    expect(x(99)).toBe(390);
  });

  it('put the largest value at the top', () => {
    const y = linearScale([0, 100], yRange(frame));
    expect(y(0)).toBe(270);
    expect(y(100)).toBe(10);
  });

  it('space decades evenly on a log axis', () => {
    const x = logScale([0.1, 1000], [0, 400]);
    expect(x(0.1)).toBeCloseTo(0);
    expect(x(1)).toBeCloseTo(100);
    expect(x(10)).toBeCloseTo(200);
    expect(x(0)).toBeCloseTo(0);
  });

  it('refuse an empty or non-positive domain', () => {
    expect(() => linearScale([1, 1], [0, 1])).toThrow(RangeError);
    expect(() => logScale([0, 10], [0, 1])).toThrow(RangeError);
  });
});

describe('paths', () => {
  it('sample both ends, evenly or by decade', () => {
    expect(samples(0, 10, 3)).toEqual([0, 5, 10]);
    const log = samples(1, 100, 3, true);
    expect(log[1]).toBeCloseTo(10);
    expect(() => samples(0, 1, 1)).toThrow(RangeError);
  });

  it('draw a line through the points', () => {
    expect(linePath([{ x: 0, y: 1 }, { x: 2.04, y: 3 }])).toBe('M0.0,1.0 L2.0,3.0');
    const identity = (v: number): number => v;
    expect(functionPath([0, 1], (v) => v * 2, identity, identity)).toBe('M0.0,0.0 L1.0,2.0');
  });

  it('close the shape under a line down to a baseline', () => {
    expect(areaUnder('M0.0,1.0 L2.0,3.0', 0, 2, 10)).toBe('M0.0,1.0 L2.0,3.0 L2.0,10.0 L0.0,10.0 Z');
  });
});
