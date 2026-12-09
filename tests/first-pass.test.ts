import { describe, expect, it } from 'vitest';
import { strings } from '../src/i18n';
import { CONTROLS, DEFAULTS, DOSE, firstPassView, passageOf, STAGES, yPosition } from '../src/lib/first-pass';

describe('first pass', () => {
  it('has a label and a slider text for every control, and a name for every stage', () => {
    const view = firstPassView(DEFAULTS, strings);
    for (const control of CONTROLS) {
      expect(strings.firstPass.controls).toHaveProperty(control.name);
      expect(view.texts[control.name]).toBeTruthy();
    }
    expect(strings.firstPass.stages).toHaveLength(STAGES);
  });

  it('applies each loss to what the step before has left', () => {
    const p = passageOf({ absorbed: 80, gut: 20, liver: 50 });
    expect(p.amounts).toEqual([100, 80, 64, 32]);
    expect(p.gutLost).toBeCloseTo(16, 10);
    expect(p.liverLost).toBeCloseTo(32, 10);
    expect(p.f).toBeCloseTo(0.32, 10);
  });

  it('gives 100 % when everything is absorbed and nothing is transformed', () => {
    const p = passageOf({ absorbed: 100, gut: 0, liver: 0 });
    expect(p.f).toBe(1);
    expect(p.large).toBe(false);
    const view = firstPassView({ absorbed: 100, gut: 0, liver: 0 }, strings);
    expect(view.shown.lost1).toBe(false);
    expect(view.shown.lost3).toBe(false);
  });

  it('never goes up from one stage to the next, whatever the controls', () => {
    for (let absorbed = 20; absorbed <= 100; absorbed += 10) {
      for (let gut = 0; gut <= 80; gut += 10) {
        for (let liver = 0; liver <= 90; liver += 10) {
          const { amounts } = passageOf({ absorbed, gut, liver });
          expect(amounts[1]).toBeLessThanOrEqual(amounts[0]);
          expect(amounts[2]).toBeLessThanOrEqual(amounts[1]);
          expect(amounts[3]).toBeLessThanOrEqual(amounts[2]);
          expect(amounts[3]).toBeGreaterThan(0);
        }
      }
    }
  });

  it('draws bars as tall as the amounts and the lost part above them', () => {
    const view = firstPassView(DEFAULTS, strings);
    expect(Number(view.attrs.bar0?.height)).toBeCloseTo(yPosition(0) - yPosition(DOSE), 6);
    expect(Number(view.attrs.bar3?.y)).toBeCloseTo(yPosition(32), 6);
    expect(Number(view.attrs.lost3?.y)).toBeCloseTo(yPosition(64), 6);
    expect(Number(view.attrs.lost3?.height)).toBeCloseTo(yPosition(32) - yPosition(64), 6);
  });

  it('says when the first pass is large, and when there is none', () => {
    const d = strings.firstPass.describe;
    expect(firstPassView({ absorbed: 80, gut: 20, liver: 50 }, strings).description).toContain(d.large);
    expect(firstPassView({ absorbed: 80, gut: 10, liver: 10 }, strings).description).not.toContain(d.large);
    expect(firstPassView({ absorbed: 60, gut: 0, liver: 0 }, strings).description).toContain(d.none);
    expect(firstPassView(DEFAULTS, strings).description).toContain('32 mg');
    expect(firstPassView(DEFAULTS, strings).description).not.toMatch(/[{}]|NaN|undefined/);
  });
});
