import { describe, expect, it } from 'vitest';
import { strings } from '../src/i18n';
import { oralConcentration } from '../src/lib/pk-oral';
import {
  C_AXIS_MAX,
  CONTROLS,
  DEFAULTS,
  LEVELS,
  peaksOf,
  PROFILE_NAMES,
  PROFILES,
  REFERENCE,
  RESPONSE,
  secondPatient,
  variabilityView,
} from '../src/lib/variability';

const reference = peaksOf({ drug: REFERENCE, response: RESPONSE });

describe('variability between two patients', () => {
  it('has wording for every control, option and level', () => {
    for (const mode of ['cause', 'metaboliser'] as const) {
      for (const control of CONTROLS[mode]) {
        expect(strings.variability.controls).toHaveProperty(control.name);
        if (control.kind === 'choice') {
          const options = strings.variability.options[control.name as 'cause' | 'profile'] as Record<string, string>;
          for (const option of control.options) expect(options[option]).toBeTruthy();
        }
      }
    }
    expect(strings.variability.levels.pk).toHaveLength(LEVELS.length);
    expect(strings.variability.levels.pd).toHaveLength(LEVELS.length);
    expect(strings.variability.describe.pk).toHaveLength(LEVELS.length);
    expect(strings.variability.describe.pd).toHaveLength(LEVELS.length);
  });

  it('with a pharmacokinetic cause, changes the concentration and so the effect', () => {
    const slower = peaksOf(secondPatient('cause', { cause: 'pk', level: 0 }));
    expect(slower.concentration).toBeGreaterThan(reference.concentration);
    expect(slower.effect).toBeGreaterThan(reference.effect);
    const faster = peaksOf(secondPatient('cause', { cause: 'pk', level: 2 }));
    expect(faster.concentration).toBeLessThan(reference.concentration);
    expect(faster.effect).toBeLessThan(reference.effect);
  });

  it('with a pharmacodynamic cause, keeps the concentration and changes the effect', () => {
    const sensitive = peaksOf(secondPatient('cause', { cause: 'pd', level: 0 }));
    expect(sensitive.concentration).toBe(reference.concentration);
    expect(sensitive.effect).toBeGreaterThan(reference.effect);
    const view = variabilityView('cause', { cause: 'pd', level: 0 }, strings);
    expect(view.paths.c).toBe(view.paths.cRef);
    expect(view.paths.e).not.toBe(view.paths.eRef);
    expect(view.description).toContain(strings.variability.describe.concentration.same.slice(0, 30));
  });

  it('shows no difference at the middle level', () => {
    for (const cause of ['pk', 'pd']) {
      const view = variabilityView('cause', { cause, level: 1 }, strings);
      expect(view.paths.c).toBe(view.paths.cRef);
      expect(view.paths.e).toBe(view.paths.eRef);
    }
  });

  it('orders the four profiles, the rapid one being the reference', () => {
    expect(PROFILES.rapid).toBe(1);
    expect(PROFILES.slow).toBe(0.1);
    const peaks = PROFILE_NAMES.map((profile) => peaksOf(secondPatient('metaboliser', { profile })).concentration);
    expect(peaks[0]).toBeGreaterThan(peaks[1]!);
    expect(peaks[1]).toBeGreaterThan(peaks[2]!);
    expect(peaks[2]).toBeGreaterThan(peaks[3]!);
    expect(peaks[2]).toBe(reference.concentration);
    for (const profile of PROFILE_NAMES) {
      const { drug } = secondPatient('metaboliser', { profile });
      for (let t = 0; t <= 24; t += 0.25) expect(oralConcentration(t, drug)).toBeLessThanOrEqual(C_AXIS_MAX);
    }
  });

  it('describes every state without leftovers', () => {
    const texts = [
      ...LEVELS.flatMap((_, level) => ['pk', 'pd'].map((cause) => variabilityView('cause', { cause, level }, strings).description)),
      ...PROFILE_NAMES.map((profile) => variabilityView('metaboliser', { profile }, strings).description),
      variabilityView('cause', DEFAULTS.cause, strings).description,
    ];
    for (const text of texts) expect(text).not.toMatch(/[{}]|NaN|undefined/);
  });
});
