import { describe, expect, it } from 'vitest';
import { strings } from '../src/i18n';
import {
  activity,
  associatedConcentration,
  CONTROLS,
  DAYS,
  DEFAULTS,
  INDUCER_STOP_DAY,
  interactionView,
  PERCENT_AXIS_MAX,
  phaseAt,
  START_DAY,
} from '../src/lib/interaction';

describe('enzyme interaction', () => {
  it('has a label for each control and option', () => {
    for (const control of CONTROLS) expect(strings.interaction.controls).toHaveProperty(control.name);
    expect(Object.keys(strings.interaction.options.kind)).toEqual(['inducer', 'inhibitor']);
  });

  it('leaves the enzyme at its baseline until the added drug starts', () => {
    for (const kind of ['inducer', 'inhibitor'] as const) {
      expect(activity(kind, 0)).toBe(1);
      expect(activity(kind, START_DAY)).toBe(1);
      expect(associatedConcentration(kind, 1)).toBe(100);
    }
  });

  it('shows induction as slow and inhibition as quick: one day after the start', () => {
    const day = START_DAY + 1;
    const inductionDone = (activity('inducer', day) - 1) / (2 - 1);
    const inhibitionDone = (1 - activity('inhibitor', day)) / (1 - 0.4);
    expect(inductionDone).toBeLessThan(0.5);
    expect(inductionDone).toBeGreaterThan(0.2); // visible within the first 24 hours
    expect(inhibitionDone).toBeGreaterThan(0.95);
  });

  it('takes days to come back after the inducer stops', () => {
    const atStop = activity('inducer', INDUCER_STOP_DAY);
    expect(atStop).toBeGreaterThan(1.8);
    expect(activity('inducer', INDUCER_STOP_DAY + 1)).toBeGreaterThan(1.4);
    expect(activity('inducer', DAYS)).toBeLessThan(1.2);
    expect(activity('inducer', DAYS)).toBeGreaterThan(1);
  });

  it('moves the associated drug the other way, and stays on the chart', () => {
    expect(associatedConcentration('inducer', 7)).toBeLessThan(100);
    expect(associatedConcentration('inhibitor', 7)).toBeGreaterThan(100);
    for (let day = 0; day <= DAYS; day += 0.25) {
      for (const kind of ['inducer', 'inhibitor'] as const) {
        expect(associatedConcentration(kind, day)).toBeLessThanOrEqual(PERCENT_AXIS_MAX);
        expect(100 * activity(kind, day)).toBeLessThanOrEqual(PERCENT_AXIS_MAX);
      }
    }
  });

  it('names the phase and never shows a stop for the inhibitor', () => {
    expect(phaseAt('inducer', 1)).toBe('before');
    expect(phaseAt('inducer', 5)).toBe('during');
    expect(phaseAt('inducer', 10)).toBe('after');
    expect(phaseAt('inhibitor', 10)).toBe('during');
    const d = strings.interaction.describe;
    expect(interactionView({ kind: 'inducer', t: 10 }, strings).description).toContain(d.inducer.after);
    expect(interactionView({ kind: 'inhibitor', t: 10 }, strings).description).toContain(d.inhibitor.during);
    expect(interactionView({ kind: 'inhibitor', t: 10 }, strings).shown.stop).toBe(false);
    expect(interactionView(DEFAULTS, strings).shown.stop).toBe(true);
    expect(interactionView(DEFAULTS, strings).description).not.toMatch(/[{}]|NaN|undefined/);
  });
});
