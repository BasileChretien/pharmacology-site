import { describe, expect, it } from 'vitest';
import { strings } from '../src/i18n';
import {
  bioavailabilityView,
  C_AXIS_MAX,
  comparisonOf,
  CONTROLS,
  DEFAULTS,
  F_VALUES,
  IV_DOSE,
  ivConcentration,
  KA_VALUES,
  MODES,
  REFERENCE_FORM,
  SPEEDS,
} from '../src/lib/bioavailability';
import { oralConcentration } from '../src/lib/pk-oral';

const at = (f: number, ka: number) => ({ f: F_VALUES.indexOf(f), ka: KA_VALUES.indexOf(ka) });

describe('bioavailability', () => {
  it('has a label and a slider text for every control, and a word for every speed', () => {
    const view = bioavailabilityView('measure', DEFAULTS.measure, strings);
    for (const control of CONTROLS) {
      expect(strings.bioavailability.controls).toHaveProperty(control.name);
      expect(view.texts[control.name]).toBeTruthy();
    }
    expect(SPEEDS).toHaveLength(KA_VALUES.length);
    for (const speed of SPEEDS) expect(strings.bioavailability.speeds[speed]).toBeTruthy();
  });

  it('gives F as the ratio of the areas at equal doses', () => {
    for (const f of F_VALUES) {
      const c = comparisonOf('measure', at(f, 1));
      expect(c.oral.dose).toBe(IV_DOSE);
      expect(c.aucOral / c.aucIv).toBeCloseTo(f, 10);
    }
  });

  it('matches the area found by adding up the curve', () => {
    const c = comparisonOf('measure', at(0.5, 1));
    let sum = 0;
    const step = 0.01;
    for (let t = 0; t < 200; t += step) sum += oralConcentration(t + step / 2, c.oral) * step;
    expect(sum).toBeCloseTo(c.aucOral, 2);
  });

  it('changes the peak but not the area when absorption is faster', () => {
    const slow = comparisonOf('measure', at(0.5, 0.3));
    const fast = comparisonOf('measure', at(0.5, 3));
    expect(fast.cmax).toBeGreaterThan(slow.cmax);
    expect(fast.tmax).toBeLessThan(slow.tmax);
    expect(fast.aucOral).toBe(slow.aucOral);
  });

  it('in a relay, divides the intravenous dose by F and keeps the areas equal', () => {
    const c = comparisonOf('relay', at(0.25, 1));
    expect(c.oral.dose).toBe(400);
    expect(c.aucOral).toBeCloseTo(c.aucIv, 10);
    const text = bioavailabilityView('relay', at(0.25, 1), strings).description;
    expect(text).toContain('100 / 0,25 = 400 mg');
  });

  it('stays on the chart', () => {
    expect(ivConcentration(0)).toBeLessThanOrEqual(C_AXIS_MAX);
    for (const mode of MODES) {
      for (const f of F_VALUES) for (const ka of KA_VALUES) expect(comparisonOf(mode, at(f, ka)).cmax).toBeLessThanOrEqual(C_AXIS_MAX);
    }
  });

  it('describes both modes without leftovers', () => {
    for (const mode of MODES) {
      for (const f of F_VALUES) {
        for (const ka of KA_VALUES) expect(bioavailabilityView(mode, at(f, ka), strings).description).not.toMatch(/[{}]|NaN|undefined/);
      }
      expect(strings.bioavailability.legend.oral[mode]).toBeTruthy();
      expect(strings.bioavailability.legend.reference[mode]).toBeTruthy();
      expect(strings.bioavailability.formula[mode].length).toBeGreaterThan(0);
    }
    expect(bioavailabilityView('measure', DEFAULTS.measure, strings).description).toContain(strings.bioavailability.speeds.medium);
  });

  it('compares with another oral form: same curves when the settings are those of the reference', () => {
    const same = bioavailabilityView('relative', at(REFERENCE_FORM.f, REFERENCE_FORM.ka), strings);
    expect(same.paths.oral).toBe(same.paths.iv);
    expect(same.description).toContain(strings.bioavailability.describe.same);
    const lower = bioavailabilityView('relative', at(0.25, 1), strings);
    expect(lower.description).toContain('33,3 %');
    expect(lower.description).not.toContain(strings.bioavailability.describe.same);
  });

  it('shows an earlier and higher peak when a slow form is absorbed faster', () => {
    const d = strings.bioavailability.describe;
    const start = bioavailabilityView('release', DEFAULTS.release, strings);
    expect(start.paths.oral).toBe(start.paths.iv);
    expect(start.description).toContain(d.asDesigned);
    const opened = comparisonOf('release', at(0.75, 3));
    const designed = comparisonOf('release', at(0.75, 0.3));
    expect(opened.cmax).toBeGreaterThan(designed.cmax);
    expect(opened.tmax).toBeLessThan(designed.tmax);
    expect(bioavailabilityView('release', at(0.75, 3), strings).description).toContain(d.faster);
  });
});
