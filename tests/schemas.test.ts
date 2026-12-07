import { describe, expect, it } from 'vitest';
import { hasBareNumber, questionSchema } from '../src/lib/schemas';

const base = { tracks: ['all'], stem: 'Question ?', explanation: 'Parce que.', sources: [] };
const shortAnswer = (answer: string) => questionSchema.safeParse({ ...base, id: 'a', type: 'qroc', answer });

describe('hasBareNumber', () => {
  it('finds a number that stands on its own', () => {
    for (const answer of ['1,5', 'INR 2-3', '−70 mV', '-70 mV', '10 000 UI', '1/2', '2 à 3', '0,5 mg/kg', '50 %']) {
      expect(hasBareNumber(answer), answer).toBe(true);
    }
  });

  it('accepts a digit that is part of a name', () => {
    for (const answer of ['α1-bloquant', '5-HT3', 'COX-2', 'CYP3A4', 'Volume de distribution', 'vitamine B12']) {
      expect(hasBareNumber(answer), answer).toBe(false);
    }
  });
});

describe('questionSchema: short answers', () => {
  it('refuses a short-answer question whose answer holds a bare number', () => {
    const result = shortAnswer('INR 2-3');
    expect(result.success).toBe(false);
    expect(JSON.stringify(result.error?.issues)).toContain('calcul');
  });

  it('accepts words, and names that contain a digit', () => {
    expect(shortAnswer('Volume de distribution').success).toBe(true);
    expect(shortAnswer('α1-bloquant').success).toBe(true);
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
