import { describe, expect, it } from 'vitest';
import { strings } from '../src/i18n';
import { hillEffect } from '../src/lib/pd';
import { oralConcentration } from '../src/lib/pk-oral';
import { C_MAX_AXIS, CONTROLS, DEFAULTS, doseOf, DOSES, DURATION, RESPONSE, timeCourseView } from '../src/lib/time-course';

describe('time course', () => {
  it('has a label for each control', () => {
    for (const control of CONTROLS) expect(strings.timeCourse.controls).toHaveProperty(control.name);
  });

  it('keeps every dose on the chart', () => {
    for (let i = 0; i < DOSES.length; i += 1) {
      const drug = doseOf({ dose: i, t: 0 });
      for (let t = 0; t <= DURATION; t += 0.25) {
        expect(oralConcentration(t, drug)).toBeLessThan(C_MAX_AXIS);
      }
    }
  });

  it('reads the concentration and the effect at the chosen moment', () => {
    const view = timeCourseView({ dose: DOSES.indexOf(100), t: 2 }, strings);
    const c = oralConcentration(2, doseOf({ dose: DOSES.indexOf(100) }));
    expect(view.texts.concentration).toBe(`${c.toFixed(2).replace('.', ',')} mg/L`);
    expect(view.texts.effect).toContain(hillEffect(c, RESPONSE).toFixed(1).replace('.', ','));
    expect(view.description).not.toMatch(/[{}]|NaN|undefined/);
  });

  it('gives different effects at different moments for the same dose', () => {
    const early = timeCourseView({ ...DEFAULTS, t: 2 }, strings);
    const late = timeCourseView({ ...DEFAULTS, t: 20 }, strings);
    expect(early.paths.effect).toBe(late.paths.effect);
    expect(early.texts.effect).not.toBe(late.texts.effect);
    expect(Number(early.attrs.eDot?.cy)).toBeLessThan(Number(late.attrs.eDot?.cy));
  });

  it('shows no drug and no effect at time zero', () => {
    const view = timeCourseView({ ...DEFAULTS, t: 0 }, strings);
    expect(view.texts.concentration).toBe('0 mg/L');
    expect(view.texts.effect).toBe('0 %');
  });
});
