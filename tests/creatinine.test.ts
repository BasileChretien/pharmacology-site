import { describe, expect, it } from 'vitest';
import { strings } from '../src/i18n';
import { CL_AXIS_MAX, cockcroftGault, CONTROLS, creatinineView, DEFAULTS, yPosition } from '../src/lib/creatinine';

describe('Cockcroft and Gault', () => {
  it('has a label for every control and a slider text for every range', () => {
    const view = creatinineView(DEFAULTS, strings);
    for (const control of CONTROLS) {
      expect(strings.creatinine.controls).toHaveProperty(control.name);
      if (control.kind === 'range') expect(view.texts[control.name]).toBeTruthy();
    }
  });

  it("gives the lesson's worked example: man, 80 years, 60 kg, 123 µmol/L, 36 mL/min", () => {
    expect(cockcroftGault('male', 80, 60, 123)).toBeCloseTo(36, 10);
    const view = creatinineView(DEFAULTS, strings);
    expect(view.texts.outClearance).toBe('36 mL/min');
    expect(view.description).toContain('36 mL/min');
    expect(Number(view.attrs.mark?.cy)).toBeCloseTo(yPosition(36), 6);
  });

  it('halves between 40 and 90 years, other things equal', () => {
    expect(cockcroftGault('male', 90, 70, 100) / cockcroftGault('male', 40, 70, 100)).toBeCloseTo(0.5, 10);
  });

  it('is lower for a woman, by the ratio of the coefficients', () => {
    expect(cockcroftGault('female', 60, 60, 100) / cockcroftGault('male', 60, 60, 100)).toBeCloseTo(1.04 / 1.23, 10);
    expect(creatinineView({ ...DEFAULTS, sex: 'female' }, strings).description).toContain('1,04');
  });

  it('stays on the chart for every position of the controls', () => {
    const ranges = CONTROLS.filter((c) => c.kind === 'range');
    const weight = ranges.find((c) => c.name === 'weight')!;
    const creatinine = ranges.find((c) => c.name === 'creatinine')!;
    const age = ranges.find((c) => c.name === 'age')!;
    expect(cockcroftGault('male', age.min, weight.max, creatinine.min)).toBeLessThanOrEqual(CL_AXIS_MAX);
    expect((123 - creatinine.min) % creatinine.step).toBe(0);
  });

  it('refuses a creatinine of zero', () => {
    expect(() => cockcroftGault('male', 50, 70, 0)).toThrow(RangeError);
  });
});
