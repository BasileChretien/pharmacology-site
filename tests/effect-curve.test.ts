import { describe, expect, it } from 'vitest';
import { strings } from '../src/i18n';
import {
  CONTROLS,
  curvesFor,
  DEFAULTS,
  EC50_VALUES,
  EFFECT_CURVE_MODES,
  effectCurveView,
  PROBE_VALUES,
  RATIO_VALUES,
  REFERENCE,
  yPosition,
} from '../src/lib/effect-curve';

describe.each(EFFECT_CURVE_MODES)('%s mode', (mode) => {
  it('has a default for every control, a label for each, and a formula', () => {
    for (const control of CONTROLS[mode]) {
      expect(DEFAULTS[mode]).toHaveProperty(control.name);
      expect(strings.effectCurve.controls).toHaveProperty(control.name);
      if (control.kind === 'choice') {
        const options = strings.effectCurve.options as Record<string, Record<string, string>>;
        for (const option of control.options) expect(options[control.name]).toHaveProperty(option);
      }
    }
    expect(strings.effectCurve.formulas[mode].length).toBeGreaterThan(0);
  });

  it('draws both curves and describes its starting state', () => {
    const view = effectCurveView(mode, DEFAULTS[mode], strings);
    expect(view.paths.curve).toMatch(/^M[\d.]+,[\d.]+ L/);
    expect(view.paths.reference).toMatch(/^M/);
    expect(view.description.length).toBeGreaterThan(40);
    expect(view.description).not.toMatch(/[{}]|NaN|undefined/);
  });

  it('gives each slider a text for its value', () => {
    const view = effectCurveView(mode, DEFAULTS[mode], strings);
    for (const control of CONTROLS[mode]) {
      if (control.kind === 'range') expect(view.texts[control.name]).toBeTruthy();
    }
  });
});

describe('shape mode', () => {
  const at = (changes: Record<string, number>) => effectCurveView('shape', { ...DEFAULTS.shape, ...changes }, strings);

  it('starts on the reference drug', () => {
    expect(curvesFor('shape', DEFAULTS.shape).current).toEqual(REFERENCE);
  });

  it('reads 75 % at 6 mg/L, as in the lesson', () => {
    expect(at({ c: PROBE_VALUES.indexOf(6) }).description).toContain('75 %');
  });

  it('says what moved compared with the start', () => {
    const d = strings.effectCurve.describe;
    expect(at({ ec50: EC50_VALUES.indexOf(0.5) }).description).toContain(d.ec50Lower);
    expect(at({ ec50: EC50_VALUES.indexOf(20) }).description).toContain(d.ec50Higher);
    expect(at({ emax: 60 }).description).toContain(d.emaxLower);
    expect(at({ hill: 3 }).description).toContain(d.hillHigher);
    expect(at({ hill: 0.5 }).description).toContain(d.hillLower);
    expect(at({}).description).not.toContain(d.ec50Lower);
  });

  it('places the plateau line at the maximal effect', () => {
    expect(at({ emax: 60 }).attrs.plateau?.y1).toBeCloseTo(yPosition(60));
  });
});

describe('agonist mode', () => {
  const d = strings.effectCurve.describe;
  const at = (changes: Record<string, number>) => effectCurveView('agonist', { ...DEFAULTS.agonist, ...changes }, strings);

  it('names B from its intrinsic activity', () => {
    expect(at({ alpha: 1 }).description).toContain(d.kindFull);
    expect(at({ alpha: 0.5 }).description).toContain(d.kindPartial);
    expect(at({ alpha: 0 }).description).toContain(d.kindAntagonist);
  });

  it('hides the EC50 mark when B has no effect of its own', () => {
    expect(at({ alpha: 0 }).shown.ec50).toBe(false);
    expect(at({ alpha: 0.2 }).shown.ec50).toBe(true);
  });

  it('keeps the EC50 when only the intrinsic activity changes', () => {
    expect(curvesFor('agonist', { ...DEFAULTS.agonist, alpha: 0.2 }).current.ec50).toBe(REFERENCE.ec50);
    expect(at({ alpha: 0.2 }).description).toContain('2 mg/L');
  });

  it('keeps the plateau when only the affinity changes', () => {
    const low = curvesFor('agonist', { alpha: 1, ec50b: EC50_VALUES.indexOf(0.2) }).current;
    expect(low.emax).toBe(REFERENCE.emax);
    expect(at({ ec50b: EC50_VALUES.indexOf(0.2) }).description).toMatch(/gauche/);
    expect(at({ ec50b: EC50_VALUES.indexOf(50) }).description).toMatch(/droite/);
  });
});

describe('antagonist mode', () => {
  it('shows one slider at a time, the one of the chosen antagonist', () => {
    const view = (type: string) => effectCurveView('antagonist', { ...DEFAULTS.antagonist, type }, strings);
    expect(view('none').shown).toMatchObject({ ratio: false, blocked: false });
    expect(view('competitive').shown).toMatchObject({ ratio: true, blocked: false });
    expect(view('irreversible').shown).toMatchObject({ ratio: false, blocked: true });
  });

  it('competitive: same plateau, EC50 multiplied by the ratio', () => {
    const state = { type: 'competitive', ratio: RATIO_VALUES.indexOf(10), blocked: 50 };
    expect(curvesFor('antagonist', state).current).toEqual({ ...REFERENCE, ec50: 20 });
    expect(effectCurveView('antagonist', state, strings).description).toContain('20 mg/L');
  });

  it('irreversible: lower plateau, same EC50', () => {
    const state = { type: 'irreversible', ratio: 0, blocked: 30 };
    expect(curvesFor('antagonist', state).current).toEqual({ ...REFERENCE, emax: 70 });
    expect(effectCurveView('antagonist', state, strings).description).toContain('70 %');
  });
});
