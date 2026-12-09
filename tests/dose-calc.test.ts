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
  roundHalfUp,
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

describe('what the calculator shows is the exact result, rounded as stated', () => {
  /** The number in a displayed text such as "0,15 mL" or "≈ 42 gouttes/min". */
  const shown = (text: string | undefined): number => Number((text ?? '').replace(/[^\d,]/g, '').replace(',', '.'));
  const HUNDREDTH = 0.005 + 1e-9;
  const UNIT = 0.5 + 1e-9;

  function states(mode: (typeof MODES)[number]): DiagramState[] {
    let all: DiagramState[] = [{ ...DEFAULTS[mode] }];
    for (const control of CONTROLS[mode]) {
      const values: (number | string)[] = [];
      if (control.kind === 'range') for (let v = control.min; v <= control.max; v += control.step) values.push(v);
      else values.push(...control.options);
      all = all.flatMap((state) => values.map((value) => ({ ...state, [control.name]: value })));
    }
    return all;
  }

  /** Exact results of a mode, by readout, with the rounding each one states. */
  function exact(mode: (typeof MODES)[number], s: DiagramState): Record<string, [number, number]> {
    const g = (name: string): number => Number(s[name]);
    if (mode === 'volume') return { outConcentration: [g('amount') / g('ampoule'), HUNDREDTH], outVolume: [(g('dose') * g('ampoule')) / g('amount'), HUNDREDTH] };
    if (mode === 'weight') return { outDose: [g('perKg') * g('weight'), HUNDREDTH], outVolume: [(g('perKg') * g('weight')) / g('strength'), HUNDREDTH] };
    if (mode === 'percent') return { outAmount: [(g('percent') * g('ampoule')) / 100, HUNDREDTH] };
    if (mode === 'dilution') return { outAdded: [g('final') - g('ampoule'), HUNDREDTH], outConcentration: [g('amount') / g('final'), HUNDREDTH] };
    if (mode === 'flow') return { outFlow: [g('syringe') / g('hours'), HUNDREDTH] };
    if (mode === 'drip') {
      const perMl = { standard: 20, blood: 15, precise: 60 }[String(s.set)]!;
      return { outMinutes: [g('hours') * 60, 0], outDrops: [(g('bag') * perMl) / (g('hours') * 60), UNIT] };
    }
    return { outFlow: [g('perHour') / g('strength'), 1e-9] };
  }

  it.each(MODES)('%s: every readout, over the whole range of the sliders', (mode) => {
    for (const state of states(mode)) {
      const v = doseCalcView(mode, state, strings);
      for (const [key, [value, tolerance]] of Object.entries(exact(mode, state))) {
        const display = shown(v.texts[key]);
        expect(Math.abs(display - value), `${mode} ${key} ${JSON.stringify(state)}: ${v.texts[key]}`).toBeLessThanOrEqual(tolerance);
        if (value > 0) expect(display, `${mode} ${key} ${JSON.stringify(state)}`).toBeGreaterThan(0);
      }
      expect(shown(v.texts.barPart)).toBeGreaterThan(0);
    }
  });

  it('shows small results in full', () => {
    expect(view('percent', { percent: 3, ampoule: 5 }).texts.outAmount).toBe('0,15 g');
    expect(view('percent', { percent: 1, ampoule: 5 }).texts.outAmount).toBe('0,05 g');
    expect(view('weight', { perKg: 1, weight: 6, strength: 40 }).texts.outVolume).toBe('0,15 mL');
    expect(view('volume', { dose: 5, amount: 100, ampoule: 3 }).texts.outVolume).toBe('0,15 mL');
  });

  it('rounds a 5 at the third decimal up, whatever its binary form', () => {
    // 7 mg/kg x 10 kg / 40 mg/mL = 1.75 ; 5 x 7 / 40 = 0.875 ; 5 x 7 / 200 would be 0.175
    expect(view('volume', { dose: 5, amount: 40, ampoule: 7 }).texts.outVolume).toBe('0,88 mL');
    expect(view('volume', { dose: 5, amount: 40, ampoule: 3 }).texts.outVolume).toBe('0,38 mL');
    expect(view('volume', { dose: 5, amount: 40, ampoule: 9 }).texts.outVolume).toBe('1,13 mL');
  });

  it('rate: the flow shown is exact, so the duration shown follows from it', () => {
    for (const state of states('rate')) {
      const flow = Number(state.perHour) / Number(state.strength);
      expect(Number.isInteger(Math.round(flow * 100 * 1e6) / 1e6)).toBe(true);
      const v = doseCalcView('rate', state, strings);
      const [hours, minutes] = (v.texts.outDuration ?? '').match(/\d+/g)!.map(Number);
      const fromShown = (Number(state.syringe) / shown(v.texts.outFlow)) * 60;
      expect(Math.abs(hours! * 60 + minutes! - fromShown)).toBeLessThanOrEqual(UNIT);
    }
  });

  it('dilution: there is always solute to add', () => {
    for (const state of states('dilution')) expect(Number(state.final) - Number(state.ampoule)).toBeGreaterThan(0);
    expect(view('dilution').texts.outAdded).toBe('40 mL');
  });

  it('rounds a final 5 up even when the value has no exact binary form', () => {
    expect(roundHalfUp(0.175, 2)).toBe(0.18);
    expect(roundHalfUp(1.005, 2)).toBe(1.01);
    expect(roundHalfUp(0.15, 1)).toBe(0.2);
    expect(roundHalfUp(41.5, 0)).toBe(42);
  });

  it('says how it rounds', () => {
    expect(strings.doseCalc.formulaNote).toContain('centième');
  });
});
