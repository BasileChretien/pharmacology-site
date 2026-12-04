import { describe, expect, it } from 'vitest';
import {
  curvePath,
  DEFAULT_REGIMEN,
  PLOT,
  readouts,
  TARGET_ZONE,
  withLoadingDose,
  xPosition,
  yAxisMax,
  yPosition,
  zonePosition,
} from '../src/lib/sandbox';

describe('sandbox defaults', () => {
  it('start with an average concentration inside the fictitious target zone', () => {
    expect(readouts(DEFAULT_REGIMEN).averageZone).toBe('inside');
  });
});

describe('readouts', () => {
  it('reports half-life, steady-state levels and five half-lives to plateau', () => {
    const out = readouts(DEFAULT_REGIMEN);
    expect(out.halfLife).toBeCloseTo(6.931, 3);
    expect(out.average).toBeCloseTo(2.5, 10);
    expect(out.plateauTime).toBeCloseTo(5 * out.halfLife, 10);
  });

  it('shows the average leaving the zone when clearance is divided by three', () => {
    const out = readouts({ ...DEFAULT_REGIMEN, cl: DEFAULT_REGIMEN.cl / 3 });
    expect(out.average).toBeCloseTo(7.5, 10);
    expect(out.averageZone).toBe('above');
    expect(out.plateauTime).toBeCloseTo(3 * readouts(DEFAULT_REGIMEN).plateauTime, 10);
  });
});

describe('zonePosition', () => {
  it('places a concentration relative to the target zone', () => {
    expect(zonePosition(TARGET_ZONE.min - 0.1)).toBe('below');
    expect(zonePosition(TARGET_ZONE.min)).toBe('inside');
    expect(zonePosition(TARGET_ZONE.max)).toBe('inside');
    expect(zonePosition(TARGET_ZONE.max + 0.1)).toBe('above');
  });
});

describe('withLoadingDose', () => {
  it('sets the dose that reaches the average steady-state level at once', () => {
    expect(withLoadingDose(DEFAULT_REGIMEN, true).loadingDose).toBeCloseTo(125, 10);
  });

  it('removes the loading dose when disabled, without changing the input', () => {
    const loaded = withLoadingDose(DEFAULT_REGIMEN, true);
    expect(withLoadingDose(loaded, false).loadingDose).toBeNull();
    expect(loaded.loadingDose).not.toBeNull();
    expect(DEFAULT_REGIMEN.loadingDose).toBeNull();
  });
});

describe('axis and drawing', () => {
  it('keeps the default axis when concentrations fall and grows it when they rise', () => {
    expect(yAxisMax(DEFAULT_REGIMEN)).toBe(8);
    expect(yAxisMax({ ...DEFAULT_REGIMEN, dose: 25 })).toBe(8);
    expect(yAxisMax({ ...DEFAULT_REGIMEN, cl: 0.5 })).toBeGreaterThan(8);
  });

  it('maps time and concentration into the plot area', () => {
    expect(xPosition(0)).toBe(PLOT.left);
    expect(xPosition(120)).toBe(PLOT.width - PLOT.right);
    expect(yPosition(0, 8)).toBe(PLOT.height - PLOT.bottom);
    expect(yPosition(8, 8)).toBe(PLOT.top);
    expect(yPosition(100, 8)).toBe(PLOT.top);
  });

  it('draws a path that starts with a move and stays finite', () => {
    const path = curvePath(DEFAULT_REGIMEN, 8);
    expect(path.startsWith('M')).toBe(true);
    expect(path).not.toMatch(/NaN|Infinity/);
  });
});
