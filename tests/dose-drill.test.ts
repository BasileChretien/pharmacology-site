import { describe, expect, it } from 'vitest';
import { strings } from '../src/i18n';
import { DRILL_KINDS, drawDrill, drillText, drillsOf, slipOf, type Drill } from '../src/lib/dose-drill';
import { parseNumber } from '../src/lib/quiz';

const find = (kind: (typeof DRILL_KINDS)[number], given: Record<string, number>): Drill => {
  const drill = drillsOf(kind).find((d) => Object.entries(given).every(([k, v]) => d.given[k] === v));
  if (!drill) throw new Error(`No such drill: ${kind} ${JSON.stringify(given)}`);
  return drill;
};
const answers = (drill: Drill) => Object.fromEntries(drill.steps.map((s) => [s.key, s.expected]));

describe('the prescriptions', () => {
  it.each(DRILL_KINDS)('%s offers enough variety, with every text filled', (kind) => {
    const drills = drillsOf(kind);
    expect(drills.length).toBeGreaterThanOrEqual(12);
    for (const drill of drills) {
      const text = drillText(drill, strings);
      const all = [text.prescription, ...text.steps.flatMap((s) => [s.ask, s.solution])].join(' ');
      expect(all).not.toMatch(/[{}]|undefined|NaN/);
      for (const [i, step] of text.steps.entries()) {
        expect(drill.steps[i]!.expected).toBeGreaterThan(0);
        // What the page shows as the answer must itself be marked right.
        expect(slipOf(drill.steps[i]!.expected, step.expected)).toBe('right');
        expect(parseNumber(step.expected)).toBe(drill.steps[i]!.expected);
      }
    }
  });

  it('gives the results worked by hand', () => {
    expect(answers(find('injection', { amount: 50, ampoule: 2, dose: 15 }))).toEqual({ volume: 0.6 });
    expect(answers(find('child', { perKg: 30, weight: 12, intakes: 3, strength: 30 }))).toEqual({
      daily: 360,
      perIntake: 120,
      volume: 4,
    });
    expect(answers(find('percent', { percent: 10, ampoule: 10, grams: 1.5 }))).toEqual({
      inAmpoule: 1,
      volume: 15,
      ampoules: 2,
    });
    expect(
      answers(
        find('powder', {
          vial: 1,
          solvent: 10,
          dose: 750,
          bag: 100,
          minutes: 30,
        }),
      ),
    ).toEqual({ strength: 100, volume: 7.5, perHour: 200 });
    expect(answers(find('drip', { bag: 500, hours: 4 }))).toEqual({
      perHour: 125,
      drops: 42,
    });
    expect(answers(find('syringe', { amount: 100, ampoule: 10, final: 50, perHour: 5 }))).toEqual({
      added: 40,
      strength: 2,
      flow: 2.5,
      hours: 20,
    });
    expect(answers(find('units', { daily: 24000, syringe: 48 }))).toEqual({
      drawn: 4.8,
      unitsPerHour: 1000,
      flow: 2,
    });
    expect(
      answers(
        find('tablets', {
          grams: 1.5,
          intakes: 3,
          strength: 250,
          days: 7,
          box: 16,
        }),
      ),
    ).toEqual({ perIntake: 500, tablets: 2, total: 42, boxes: 3 });
    // 1000 mL in 10 h is 100 mL/h; 700 mL are left after 3 h; 10 - 3 - 2 = 5 h to pass them.
    expect(answers(find('remaining', { bag: 1000, hours: 10, elapsed: 3, pause: 2 }))).toEqual({
      perHour: 100,
      left: 700,
      newRate: 140,
    });
    // 2 µg/kg/min × 70 kg × 60 min = 8 400 µg/h = 8.4 mg/h; 1 mg/mL in the syringe.
    expect(answers(find('microgram', { perKgMin: 2, weight: 70, amount: 50 }))).toEqual({
      mgPerHour: 8.4,
      strength: 1,
      flow: 8.4,
    });
  });

  it('draws one prescription among all, first and last included', () => {
    const all = drillsOf('drip');
    expect(drawDrill('drip', () => 0)).toEqual(all[0]);
    expect(drawDrill('drip', () => 0.999999)).toEqual(all.at(-1));
  });
});

describe('slipOf', () => {
  it.each([
    [2.5, '2,5', 'right'],
    [2.5, '2.5', 'right'],
    [42, '42', 'right'],
    [42, '41,67', 'other'],
    [0.3, '0,25', 'other'],
    [0.2, '0,25', 'other'],
    [0.3, '0,30', 'right'],
    [2.5, '25', 'tenfold-high'],
    [2.5, '2500', 'tenfold-high'],
    [2.5, '0,25', 'tenfold-low'],
    [2, '120', 'sixty'],
    [120, '2', 'sixty'],
    [2.5, '3', 'other'],
    [2.5, '0', 'other'],
    [2.5, '2,5 mL', 'unreadable'],
    [2.5, '', 'unreadable'],
  ] as const)('%d answered "%s" is %s', (expected, typed, slip) => {
    expect(slipOf(expected, typed)).toBe(slip);
  });
});
