import { describe, expect, it } from 'vitest';
import { strings } from '../src/i18n';
import { CL_VALUES, CONTROLS, DEFAULTS, halfLifeView, MARKS, paramsOf, remaining, VD_VALUES, yPosition } from '../src/lib/half-life';

const at = (cl: number, vd: number) => ({ cl: CL_VALUES.indexOf(cl), vd: VD_VALUES.indexOf(vd) });

describe('half-life', () => {
  it('has a label and a slider text for every control', () => {
    const view = halfLifeView(DEFAULTS, strings);
    for (const control of CONTROLS) {
      expect(strings.halfLife.controls).toHaveProperty(control.name);
      expect(view.texts[control.name]).toBeTruthy();
    }
  });

  it('is 0.693 × Vd / Cl', () => {
    expect(paramsOf(at(5, 50)).halfLife).toBeCloseTo(6.931, 3);
  });

  it('doubles when clearance is halved, and when the volume doubles', () => {
    const start = paramsOf(at(5, 50)).halfLife;
    expect(paramsOf(at(2.5, 50)).halfLife).toBeCloseTo(2 * start, 10);
    expect(paramsOf(at(5, 100)).halfLife).toBeCloseTo(2 * start, 10);
    expect(paramsOf(at(10, 100)).halfLife).toBeCloseTo(start, 10);
  });

  it('leaves half at each half-life: 50, 25, 12.5, about 6 and about 3 %', () => {
    expect([1, 2, 3, 4, 5].map((i) => remaining(i * 7, 7))).toEqual([50, 25, 12.5, 6.25, 3.125]);
    const view = halfLifeView(DEFAULTS, strings);
    expect(Number(view.attrs.mark1?.cy)).toBeCloseTo(yPosition(50), 6);
    expect(Number(view.attrs.mark3?.cy)).toBeCloseTo(yPosition(12.5), 6);
  });

  it('hides the marks that fall after the end of the chart, and says so', () => {
    const long = halfLifeView(at(1, 50), strings);
    expect(long.shown.mark1).toBe(true);
    expect(long.shown.mark3).toBe(false);
    expect(long.description).toContain('72 h');
    const start = halfLifeView(DEFAULTS, strings);
    for (let i = 1; i <= MARKS; i += 1) expect(start.shown[`mark${i}`]).toBe(true);
  });

  it('compares with the start', () => {
    const d = strings.halfLife.describe;
    expect(halfLifeView(at(2.5, 50), strings).description).toContain(d.longer);
    expect(halfLifeView(at(10, 50), strings).description).toContain(d.shorter);
    const same = halfLifeView(at(10, 100), strings).description;
    expect(same).not.toContain(d.longer);
    expect(same).not.toContain(d.shorter);
    expect(same).toContain('6,9 h');
  });

  it('keep the wash under the curve in step with the curve', () => {
    for (const p of [DEFAULTS, at(1, 50), at(10, 100)]) {
      const view = halfLifeView(p, strings);
      expect(view.paths.area.startsWith(view.paths.curve)).toBe(true);
    }
  });
});
