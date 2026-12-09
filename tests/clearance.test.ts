import { describe, expect, it } from 'vitest';
import { strings } from '../src/i18n';
import { C_AXIS_MAX, CL_AXIS_MAX, clearanceView, CONTROLS, DEFAULTS, eliminationOf, xPosition, yPosition } from '../src/lib/clearance';

describe('clearance', () => {
  it('has a label and a slider text for every control, and stays on the chart', () => {
    const view = clearanceView(DEFAULTS, strings);
    let maxCl = 0;
    for (const control of CONTROLS) {
      expect(strings.clearance.controls).toHaveProperty(control.name);
      expect(view.texts[control.name]).toBeTruthy();
      if (control.kind === 'range' && control.name !== 'c') maxCl += control.max;
      if (control.kind === 'range' && control.name === 'c') expect(control.max).toBeLessThanOrEqual(C_AXIS_MAX);
    }
    expect(maxCl).toBeLessThanOrEqual(CL_AXIS_MAX);
  });

  it('adds the clearances and multiplies by the concentration', () => {
    const e = eliminationOf({ renal: 2, other: 4, c: 5 });
    expect(e.total).toBe(6);
    expect(e.rate).toBe(30);
    expect(e.renalRate).toBe(10);
  });

  it('draws an area that is clearance wide and concentration high', () => {
    const view = clearanceView({ renal: 2, other: 4, c: 5 }, strings);
    const renal = view.attrs.renalBox!;
    const other = view.attrs.otherBox!;
    expect(Number(renal.width) + Number(other.width)).toBeCloseTo(xPosition(6) - xPosition(0), 6);
    expect(Number(other.x)).toBeCloseTo(xPosition(2), 6);
    expect(Number(renal.height)).toBeCloseTo(yPosition(0) - yPosition(5), 6);
  });

  it('says the total, the rate and the kidney share', () => {
    const text = clearanceView({ renal: 1.5, other: 4, c: 2 }, strings).description;
    expect(text).toContain('5,5 L/h');
    expect(text).toContain('11 mg/h');
    expect(text).toContain('3 mg/h');
    expect(text).not.toMatch(/[{}]|NaN|undefined/);
  });

  it('eliminates nothing without clearance', () => {
    expect(eliminationOf({ renal: 0, other: 0, c: 8 }).rate).toBe(0);
  });
});
