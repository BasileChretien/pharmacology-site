import { describe, expect, it } from 'vitest';
import { hasFormattedNumber, questionSchema } from '../src/lib/schemas';

const base = { tracks: ['all'], stem: 'Question ?', explanation: 'Parce que.', sources: [] };
const shortAnswer = (answer: string) => questionSchema.safeParse({ ...base, id: 'a', type: 'qroc', answer });

describe('hasFormattedNumber', () => {
  it('finds a sign, a decimal, a range, a fraction or a thousands space', () => {
    const refused = [
      '1,5', '0.5', 'INR 2-3', 'INR 2 – 3', '−70 mV', '-70 mV', '+5', '10 000 UI', '1/2', '1:10', '0,5 mg/kg',
      // A large number is typed with or without its thousands space: neither form is safe.
      '10000 UI', '4000 mg',
      // A letter touching the number does not hide it.
      '−70mV', 'INR:2-3', 'x1,5', '0,5mg/kg',
    ];
    for (const answer of refused) expect(hasFormattedNumber(answer), answer).toBe(true);
  });

  it('accepts a whole number, alone or in a name', () => {
    const accepted = [
      'diabète de type 2', 'phase 2', 'HTA de grade 3', 'facteurs 2, 7, 9 et 10', '50 %', '70 mV', '2 à 3',
      'α1-bloquant', '5-HT3', 'COX-2', 'CYP3A4', 'CYP3A4/5', 'vitamine B12', 'Volume de distribution', '500 mg', 'CYP450',
    ];
    for (const answer of accepted) expect(hasFormattedNumber(answer), answer).toBe(false);
  });
});

describe('questionSchema: short answers', () => {
  it('refuses a short-answer question whose answer holds a formatted number', () => {
    const result = shortAnswer('INR 2-3');
    expect(result.success).toBe(false);
    expect(JSON.stringify(result.error?.issues)).toContain('calcul');
  });

  it('accepts words, and whole numbers that are part of the wording', () => {
    expect(shortAnswer('Volume de distribution').success).toBe(true);
    expect(shortAnswer('α1-bloquant').success).toBe(true);
    expect(shortAnswer('diabète de type 2').success).toBe(true);
  });

  it('leaves calculation questions alone', () => {
    expect(questionSchema.safeParse({ ...base, id: 'b', type: 'calcul', answer: '1,5' }).success).toBe(true);
  });
});

describe('questionSchema: calculations', () => {
  const calcul = (answer: string) => questionSchema.safeParse({ ...base, id: 'c', type: 'calcul', answer });

  it('refuses an answer that cannot be read as a number, since no reply would ever match it', () => {
    for (const answer of ['-70 mV', 'INR 2-3', '1/2', '0,5 mg/kg', '50 %', 'sept']) {
      expect(calcul(answer).success, answer).toBe(false);
    }
  });

  it('accepts a plain number, signed or with a decimal comma', () => {
    for (const answer of ['50', '6,9', '-70', '1 250', '0.5']) {
      expect(calcul(answer).success, answer).toBe(true);
    }
  });
});
