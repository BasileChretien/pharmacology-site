import { describe, expect, it } from 'vitest';
import { strings } from '../src/i18n';
import {
  bindingOf,
  CONTROLS,
  DEFAULTS,
  DOSES,
  PARTITION_MODES,
  partitionView,
  PICTURE,
  PLASMA_LITRES,
  TISSUE_SHARES,
  TOKENS,
  tokensFor,
  TOTALS,
  volumeOf,
} from '../src/lib/partition';

const movedRight = (view: ReturnType<typeof partitionView>): number =>
  Object.entries(view.attrs).filter(
    ([name, a]) => name.startsWith('token') && Number(String(a.transform).match(/translate\((\d+)/)?.[1]) > PICTURE.zoneShift,
  ).length;

describe.each(PARTITION_MODES)('%s mode', (mode) => {
  it('has a default, a label and a slider text for every control, and a formula', () => {
    const view = partitionView(mode, DEFAULTS[mode], strings);
    for (const control of CONTROLS[mode]) {
      expect(DEFAULTS[mode]).toHaveProperty(control.name);
      expect(strings.partition.controls).toHaveProperty(control.name);
      expect(view.texts[control.name]).toBeTruthy();
    }
    expect(strings.partition.formulas[mode].length).toBeGreaterThan(0);
    expect(view.description).not.toMatch(/[{}]|NaN|undefined/);
  });

  it('places all twenty tokens', () => {
    const view = partitionView(mode, DEFAULTS[mode], strings);
    expect(Object.keys(view.attrs).filter((k) => k.startsWith('token'))).toHaveLength(TOKENS);
  });
});

describe('tokens', () => {
  it('never hide a share that is not zero, nor show one that is', () => {
    expect(tokensFor(0)).toBe(0);
    expect(tokensFor(100)).toBe(TOKENS);
    expect(tokensFor(1)).toBe(1);
    expect(tokensFor(99)).toBe(TOKENS - 1);
    expect(tokensFor(50)).toBe(10);
  });
});

describe('binding', () => {
  it('matches the worked example of the lesson: 10 mg/L bound at 90 % leaves 1 mg/L free', () => {
    const b = bindingOf({ bound: 90, total: TOTALS.indexOf(10) });
    expect(b.free).toBeCloseTo(1, 10);
    expect(b.bound).toBeCloseTo(9, 10);
  });

  it('moves the free tokens to the second zone', () => {
    const view = partitionView('binding', { bound: 75, total: 2 }, strings);
    expect(movedRight(view)).toBe(5);
  });

  it('says "strongly bound" only above 75 %', () => {
    const says = (bound: number) =>
      partitionView('binding', { bound, total: 2 }, strings).description.includes('fortement lié');
    expect(says(75)).toBe(false);
    expect(says(80)).toBe(true);
  });
});

describe('volume', () => {
  it('is the dose divided by the plasma concentration', () => {
    const v = volumeOf({ share: TISSUE_SHARES.indexOf(90), dose: DOSES.indexOf(240) });
    expect(v.inPlasma).toBeCloseTo(24, 10);
    expect(v.concentration).toBeCloseTo(6, 10);
    expect(v.vd).toBeCloseTo(40, 10);
  });

  it('equals the plasma volume when nothing goes to the tissues', () => {
    expect(volumeOf({ share: 0, dose: 0 }).vd).toBeCloseTo(PLASMA_LITRES, 10);
  });

  it('does not change with the dose, while the concentration does', () => {
    const low = volumeOf({ share: 3, dose: 0 });
    const high = volumeOf({ share: 3, dose: 3 });
    expect(high.vd).toBeCloseTo(low.vd, 10);
    expect(high.concentration).toBeCloseTo(low.concentration * 8, 10);
  });

  it('grows as more drug binds in the tissues, and the plasma concentration falls', () => {
    const vds = TISSUE_SHARES.map((_, share) => volumeOf({ share, dose: 2 }));
    for (let i = 1; i < vds.length; i += 1) {
      expect(vds[i]!.vd).toBeGreaterThan(vds[i - 1]!.vd);
      expect(vds[i]!.concentration).toBeLessThan(vds[i - 1]!.concentration);
    }
  });

  it('reads the volume against plasma and body water, with the hedge of the lesson', () => {
    const d = strings.partition.describe;
    const text = (share: number) => partitionView('volume', { share: TISSUE_SHARES.indexOf(share), dose: 2 }, strings).description;
    expect(text(0)).toContain(d.plasmaOnly);
    expect(text(50)).toContain('laisse penser');
    expect(text(99)).toContain('apparent');
    // Exactly 40 L does not exceed the 40 L of body water.
    expect(text(90)).toContain('laisse penser');
    expect(text(95)).toContain('40 L');
  });

  it('moves the tissue tokens to the second zone and the mark along the axis', () => {
    const half = partitionView('volume', { share: TISSUE_SHARES.indexOf(50), dose: 2 }, strings);
    const most = partitionView('volume', { share: TISSUE_SHARES.indexOf(99), dose: 2 }, strings);
    expect(movedRight(half)).toBe(10);
    expect(movedRight(most)).toBe(19);
    const x = (v: typeof half) => Number(String(v.attrs.vdMark?.transform).match(/translate\(([\d.]+)/)?.[1]);
    expect(x(most)).toBeGreaterThan(x(half));
  });
});
