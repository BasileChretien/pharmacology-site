import { describe, expect, it } from 'vitest';
import { strings } from '../src/i18n';
import { CONTROLS, CURVES, DEFAULTS, factorDeclineView, yPosition } from '../src/lib/factor-decline';

const at = (t: number) => factorDeclineView({ t }, strings);
const words = strings.factorDecline;

describe('clotting factors once the liver stops making them', () => {
  it('has a label and a slider text for every control', () => {
    for (const control of CONTROLS) {
      expect(words.controls).toHaveProperty(control.name);
      expect(factorDeclineView(DEFAULTS, strings).texts[control.name]).toBeTruthy();
    }
  });

  it('halves factor VII in 6 hours, factors X and II in two to three days', () => {
    expect(at(6).texts.outFast).toContain('50');
    expect(at(48).texts.outSlow).toMatch(/50.*63/);
    expect(at(72).texts.outSlow).toMatch(/35.*50/);
  });

  it('starts from the whole amount, and says so', () => {
    expect(at(0).texts.outFast).toContain('100');
    expect(at(0).texts.outSlow).toContain('100');
    expect(at(0).description).toContain(words.describe.start);
  });

  it('shows after one day a fast factor nearly gone and slow ones mostly there', () => {
    const day = at(24);
    expect(day.texts.outFast).toContain('6');
    expect(day.texts.outSlow).toMatch(/71.*79/);
    expect(day.description).toContain(words.describe.gap);
    expect(Number(day.attrs.fastMark?.cy)).toBeCloseTo(yPosition(6.25), 6);
  });

  it('changes its description on the way', () => {
    expect(at(6).description).toContain(words.describe.early);
    // At 18 hours the slow factors have lost up to a quarter: not "hardly changed".
    expect(at(18).description).toContain(words.describe.early);
    expect(words.describe.early).not.toContain('à peine');
    expect(at(120).description).toContain(words.describe.late);
    expect(at(120).texts.outFast).toBe(words.underOne);
  });

  it('draws a closed band between the two slow curves', () => {
    expect(CURVES.band.startsWith('M')).toBe(true);
    expect(CURVES.band.endsWith('Z')).toBe(true);
    expect(CURVES.band).not.toContain('NaN');
  });
});
