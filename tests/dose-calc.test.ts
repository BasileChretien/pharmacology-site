import { describe, expect, it } from 'vitest';
import { strings } from '../src/i18n';
import {
  BAR,
  concentration,
  CONTROLS,
  DEFAULTS,
  doseCalcView,
  doseForWeight,
  dropsPerMinute,
  flowRate,
  gramsAtPercent,
  MODES,
  volumeForDose,
  WEIGHT_BAR,
} from '../src/lib/dose-calc';
import type { DiagramState, RangeControl } from '../src/lib/diagram';

const view = (mode: (typeof MODES)[number], change: DiagramState = {}) =>
  doseCalcView(mode, { ...DEFAULTS[mode], ...change }, strings);

describe('dose calculations', () => {
  it.each(MODES)('%s has a label for every control, a text for every range and for every readout', (mode) => {
    const v = view(mode);
    for (const control of CONTROLS[mode]) {
      expect(strings.doseCalc.controls[mode]).toHaveProperty(control.name);
      if (control.kind === 'range') expect(v.texts[control.name]).toBeTruthy();
      else for (const option of control.options) expect(strings.doseCalc.options.set).toHaveProperty(option);
    }
    for (const key of Object.keys(strings.doseCalc.readouts[mode])) expect(v.texts[key]).toBeTruthy();
    expect(v.texts.barWhole).toBeTruthy();
    expect(v.texts.barPart).toBeTruthy();
  });

  it.each(MODES)('%s starts on a position its controls can reach', (mode) => {
    for (const control of CONTROLS[mode]) {
      if (control.kind !== 'range') continue;
      const value = Number(DEFAULTS[mode][control.name]);
      expect(value).toBeGreaterThanOrEqual(control.min);
      expect(value).toBeLessThanOrEqual(control.max);
      expect((value - control.min) % control.step).toBe(0);
    }
  });

  it('example 1: 20 mg from an ampoule of 50 mg in 10 mL is 4 mL, at 5 mg/mL', () => {
    expect(volumeForDose(20, 50, 10)).toBe(4);
    expect(concentration(50, 10)).toBe(5);
    const v = view('volume');
    expect(v.texts.outVolume).toBe('4 mL');
    expect(v.texts.outConcentration).toBe('5 mg/mL');
    expect(v.description).toContain('4 mL');
  });

  it('example 2: 300 mg from a vial of 750 mg in 5 mL is 2 mL', () => {
    expect(volumeForDose(300, 750, 5)).toBe(2);
  });

  it('example 3: 4 mg/kg for 18 kg is 72 mg, and 3.6 mL at 20 mg/mL', () => {
    expect(doseForWeight(4, 18)).toBe(72);
    const v = view('weight');
    expect(v.texts.outDose).toBe('72 mg');
    expect(v.texts.outVolume).toBe('3,6 mL');
  });

  it('example 4: 20 mL at 5 % hold 1 g', () => {
    expect(gramsAtPercent(5, 20)).toBe(1);
    expect(view('percent').texts.outAmount).toBe('1 g');
  });

  it('example 5: 100 mg in 10 mL made up to 50 mL needs 40 mL and gives 2 mg/mL', () => {
    const v = view('dilution');
    expect(v.texts.outAdded).toBe('40 mL');
    expect(v.texts.outConcentration).toBe('2 mg/mL');
    expect(v.description).toContain('10 mg par mL');
  });

  it('example 6: 50 mL in 10 h is 5 mL/h', () => {
    expect(flowRate(50, 10)).toBe(5);
    expect(view('flow').texts.outFlow).toBe('5 mL/h');
  });

  it('example 7: 500 mL in 4 h at 20 drops per mL is about 42 drops a minute', () => {
    expect(dropsPerMinute(500, 20, 240)).toBeCloseTo(41.67, 2);
    const v = view('drip');
    expect(v.texts.outMinutes).toBe('240 min');
    expect(v.texts.outDrops).toBe('≈ 42 gouttes/min');
  });

  it('counts three times more drops with a precision set than with a standard one', () => {
    expect(dropsPerMinute(500, 60, 240) / dropsPerMinute(500, 20, 240)).toBeCloseTo(3, 10);
    expect(view('drip', { set: 'precise' }).texts.outDrops).toBe('≈ 125 gouttes/min');
    expect(view('drip', { set: 'blood' }).texts.outDrops).toBe('≈ 31 gouttes/min');
  });

  it('example 8: 6 mg/h at 2 mg/mL is 3 mL/h, and 50 mL last 16 h 40 min', () => {
    const v = view('rate');
    expect(v.texts.outFlow).toBe('3 mL/h');
    expect(v.texts.outDuration).toBe('16 h 40 min');
  });

  it('draws the part as its share of the whole', () => {
    const span = BAR.right - BAR.left;
    expect(Number(view('volume').attrs.part?.width)).toBeCloseTo(0.4 * span, 1);
    expect(Number(view('dilution').attrs.part?.width)).toBeCloseTo(0.2 * span, 1);
    expect(Number(view('flow').attrs.part?.width)).toBeCloseTo(0.1 * span, 1);
  });

  it.each(MODES)('%s keeps the part inside the whole for every position of the controls', (mode) => {
    const ranges = CONTROLS[mode].filter((c): c is RangeControl => c.kind === 'range');
    const span = BAR.right - BAR.left;
    const walk = (i: number, state: DiagramState): void => {
      const control = ranges[i];
      if (!control) {
        const v = doseCalcView(mode, state, strings);
        const width = Number(v.attrs.part?.width);
        expect(width).toBeGreaterThan(0);
        expect(width).toBeLessThanOrEqual(span);
        return;
      }
      for (const value of [control.min, control.max]) walk(i + 1, { ...state, [control.name]: value });
    };
    walk(0, DEFAULTS[mode]);
  });

  it('never needs more than the scale of the mode "weight"', () => {
    const [perKg, weight, strength] = CONTROLS.weight as RangeControl[];
    expect(volumeForDose(doseForWeight(perKg!.max, weight!.max), strength!.min, 1)).toBeLessThanOrEqual(WEIGHT_BAR);
  });

  it('refuses a volume or a time of zero', () => {
    expect(() => concentration(50, 0)).toThrow(RangeError);
    expect(() => flowRate(50, 0)).toThrow(RangeError);
    expect(() => volumeForDose(10, 0, 5)).toThrow(RangeError);
  });
});
