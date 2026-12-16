import { describe, expect, it } from 'vitest';
import { countLabel, grade, isEmpty, isUnreadableNumber, normaliseText, parseNumber, score } from '../src/lib/quiz';
import { questionSchema, type Question } from '../src/lib/schemas';

const q = (input: object): Question => questionSchema.parse(input);
/** A short-answer question the schema refuses (a decimal, a range), to pin how grading treats it anyway. */
const unchecked = (input: object): Question => input as Question;
const base = { tracks: ['all'], stem: 'Question ?', explanation: 'Parce que.', sources: [] };

const qru = q({ ...base, id: 'a', type: 'qru', options: [{ text: 'A', correct: true }, { text: 'B' }] });
const qrm = q({
  ...base,
  id: 'b',
  type: 'qrm',
  options: [{ text: 'A', correct: true }, { text: 'B', correct: true }, { text: 'C' }],
});
const calcul = q({ ...base, id: 'c', type: 'calcul', answer: '6,9' });
const entier = q({ ...base, id: 'd', type: 'calcul', answer: '50' });
const qroc = q({ ...base, id: 'e', type: 'qroc', answer: 'Volume de distribution' });

describe('parseNumber', () => {
  it('reads a comma or a point as the decimal mark and ignores spaces', () => {
    expect(parseNumber('6,9')).toBe(6.9);
    expect(parseNumber(' 6.9 ')).toBe(6.9);
    expect(parseNumber('1 250')).toBe(1250);
  });

  it('refuses a number followed by a unit or by words, whatever the unit', () => {
    expect(parseNumber('50 L')).toBeNull();
    expect(parseNumber('50 mL')).toBeNull();
    expect(parseNumber('6,9 h')).toBeNull();
    expect(parseNumber('0,17 h-1')).toBeNull();
    expect(parseNumber('50 ou plus')).toBeNull();
  });

  it('accepts a sign, including the typographic minus, and a bare decimal mark', () => {
    expect(parseNumber('+5')).toBe(5);
    expect(parseNumber('-5')).toBe(-5);
    expect(parseNumber('−5')).toBe(-5);
    expect(parseNumber(',5')).toBe(0.5);
    expect(parseNumber('5,')).toBe(5);
  });

  it('returns null for text that is not a number', () => {
    expect(parseNumber('')).toBeNull();
    expect(parseNumber('beaucoup')).toBeNull();
    expect(parseNumber('environ 5')).toBeNull();
    expect(parseNumber('5 ou 6')).toBeNull();
    expect(parseNumber('L')).toBeNull();
  });
});

describe('normaliseText', () => {
  it('ignores case, accents, punctuation and extra spaces', () => {
    expect(normaliseText("  L'État  d'équilibre. ")).toBe('l etat d equilibre');
  });

  it('spells out ligatures and Greek letters instead of dropping them', () => {
    expect(normaliseText('œdème')).toBe('oedeme');
    expect(normaliseText('Œdème')).toBe(normaliseText('oedeme'));
    expect(normaliseText('β-lactamine')).toBe('beta lactamine');
    expect(normaliseText('α1')).toBe('alpha1');
    expect(normaliseText('µg')).toBe(normaliseText('μg'));
  });

  it('spells out every Greek letter, with or without an accent', () => {
    expect(normaliseText('récepteur σ')).toBe('recepteur sigma');
    expect(normaliseText('θ')).toBe('theta');
    expect(normaliseText('φ ψ χ')).toBe('phi psi chi');
    expect(normaliseText('ά')).toBe('alpha');
    expect(normaliseText('ς')).toBe('sigma');
  });
});

describe('grade: choices', () => {
  it('accepts the one correct option of a single-choice question', () => {
    expect(grade(qru, { selected: [0] })).toBe(true);
    expect(grade(qru, { selected: [1] })).toBe(false);
    expect(grade(qru, { selected: [] })).toBe(false);
  });

  it('needs exactly the correct set for a multiple-choice question', () => {
    expect(grade(qrm, { selected: [0, 1] })).toBe(true);
    expect(grade(qrm, { selected: [1, 0] })).toBe(true);
    expect(grade(qrm, { selected: [0] })).toBe(false);
    expect(grade(qrm, { selected: [0, 1, 2] })).toBe(false);
  });
});

describe('grade: calculations', () => {
  it('accepts the expected value written with a comma or a point', () => {
    expect(grade(calcul, { text: '6,9' })).toBe(true);
    expect(grade(calcul, { text: '6.9' })).toBe(true);
  });

  it('tolerates half of the last digit of the expected answer', () => {
    expect(grade(calcul, { text: '6,93' })).toBe(true);
    expect(grade(calcul, { text: '6,94' })).toBe(true);
    expect(grade(calcul, { text: '7,0' })).toBe(false);
    expect(grade(calcul, { text: '6,8' })).toBe(false);
  });

  it('expects an integer answer exactly', () => {
    expect(grade(entier, { text: '50' })).toBe(true);
    expect(grade(entier, { text: '50,0' })).toBe(true);
    expect(grade(entier, { text: '50,4' })).toBe(false);
  });

  it('never grades a number with a unit or words as right', () => {
    expect(grade(entier, { text: '50 mL' })).toBe(false);
    expect(grade(entier, { text: '50 L' })).toBe(false);
    expect(grade(entier, { text: '50 ou plus' })).toBe(false);
  });

  it('rejects an empty or non-numeric answer', () => {
    expect(grade(calcul, { text: '' })).toBe(false);
    expect(grade(calcul, { text: 'sept' })).toBe(false);
  });
});

describe('grade: short text', () => {
  it('compares without case, accents or punctuation', () => {
    expect(grade(qroc, { text: 'volume de distribution' })).toBe(true);
    expect(grade(qroc, { text: ' VOLUME  de distribution. ' })).toBe(true);
    expect(grade(qroc, { text: 'clairance' })).toBe(false);
  });

  it('ignores an article at the start of a short answer, on either side', () => {
    const bare = q({ ...base, id: 'n', type: 'qroc', answer: 'antithrombine' });
    for (const text of ['antithrombine', "l'antithrombine", 'L’antithrombine', "L' antithrombine"]) {
      expect(grade(bare, { text })).toBe(true);
    }
    const withArticle = q({ ...base, id: 'o', type: 'qroc', answer: 'Le facteur VII' });
    expect(grade(withArticle, { text: 'facteur VII' })).toBe(true);
    expect(grade(withArticle, { text: 'facteur VIII' })).toBe(false);
    // A word that only begins like an article keeps its letters, and an article is no answer.
    const word = q({ ...base, id: 'p', type: 'qroc', answer: 'lactate' });
    expect(grade(word, { text: 'ctate' })).toBe(false);
    expect(grade(bare, { text: "l'" })).toBe(false);
  });

  it('ignores the article whatever its form or its apostrophe', () => {
    const bare = q({ ...base, id: 'r', type: 'qroc', answer: 'antithrombine' });
    for (const code of [0x27, 0x2019, 0x2018, 0x2bc, 0xb4, 0x60, 0x2032]) {
      const mark = String.fromCharCode(code);
      for (const start of ['l', 'd', 'de l']) expect(grade(bare, { text: `${start}${mark}antithrombine` })).toBe(true);
    }
    const charge = q({ ...base, id: 's', type: 'qroc', answer: 'dose de charge' });
    for (const text of ['la dose de charge', 'de la dose de charge', 'une dose de charge']) {
      expect(grade(charge, { text })).toBe(true);
    }
    const factor = q({ ...base, id: 't', type: 'qroc', answer: 'facteur X' });
    expect(grade(factor, { text: 'du facteur X' })).toBe(true);
    // Only the start of the answer is an article: "dose charge" is another answer.
    expect(grade(charge, { text: 'dose charge' })).toBe(false);
    const word = q({ ...base, id: 'u', type: 'qroc', answer: 'dureté' });
    expect(grade(word, { text: 'reté' })).toBe(false);
  });

  it('reads a Roman numeral and its Arabic form as one number', () => {
    const factor = q({ ...base, id: 'v', type: 'qroc', answer: 'facteur VII' });
    for (const text of ['facteur 7', 'Facteur vii', 'le facteur 7', 'facteurVII']) {
      expect(grade(factor, { text })).toBe(true);
    }
    for (const text of ['facteur 8', 'facteur VIII', 'facteur 2', 'facteur 77']) {
      expect(grade(factor, { text })).toBe(false);
    }
    const type2 = q({ ...base, id: 'w', type: 'qroc', answer: 'diabète de type 2' });
    expect(grade(type2, { text: 'diabète de type II' })).toBe(true);
    // Letters of a name are not numbers.
    const vitamin = q({ ...base, id: 'x', type: 'qroc', answer: 'vitamine C' });
    expect(grade(vitamin, { text: 'vitamine 100' })).toBe(false);
  });

  it('takes a Greek letter and its name, joined or not, as the same answer', () => {
    const alpha = q({ ...base, id: 'f', type: 'qroc', answer: 'α1-bloquant' });
    expect(grade(alpha, { text: 'alpha-1 bloquant' })).toBe(true);
    expect(grade(alpha, { text: 'Alpha1-bloquant' })).toBe(true);
    expect(grade(alpha, { text: 'α 1 bloquant' })).toBe(true);
    expect(grade(alpha, { text: 'alpha-2 bloquant' })).toBe(false);
    expect(grade(alpha, { text: 'β1-bloquant' })).toBe(false);
  });

  it('never joins two numbers that a comma, a point or a dash kept apart', () => {
    const decimal = unchecked({ ...base, id: 'g', type: 'qroc', answer: '1,5' });
    expect(grade(decimal, { text: '15' })).toBe(false);
    expect(grade(decimal, { text: '1.5' })).toBe(true);
    const range = unchecked({ ...base, id: 'h', type: 'qroc', answer: 'INR 2-3' });
    expect(grade(range, { text: 'INR 23' })).toBe(false);
    expect(grade(range, { text: 'inr 2 - 3' })).toBe(true);
    const dose = unchecked({ ...base, id: 'i', type: 'qroc', answer: '0,5 mg/kg' });
    expect(grade(dose, { text: '05 mg/kg' })).toBe(false);
    expect(grade(dose, { text: '0.5mg/kg' })).toBe(true);
  });

  it('tells a decimal from a range', () => {
    const range = unchecked({ ...base, id: 'j', type: 'qroc', answer: 'INR 2-3' });
    expect(grade(range, { text: 'INR 2,3' })).toBe(false);
    expect(grade(range, { text: 'INR 2.3' })).toBe(false);
    expect(grade(range, { text: 'INR 2 3' })).toBe(false);
    expect(grade(range, { text: 'INR 2–3' })).toBe(true);
    const decimal = unchecked({ ...base, id: 'k', type: 'qroc', answer: '1,5' });
    expect(grade(decimal, { text: '1-5' })).toBe(false);
    expect(grade(decimal, { text: '1/5' })).toBe(false);
    expect(grade(decimal, { text: '1 , 5' })).toBe(true);
  });

  it('grades a whole number in a name whether it is spaced or not', () => {
    const type2 = q({ ...base, id: 'm', type: 'qroc', answer: 'diabète de type 2' });
    expect(grade(type2, { text: 'Diabete de type2' })).toBe(true);
    expect(grade(type2, { text: 'diabète de type 1' })).toBe(false);
  });

  it('still ignores a dash or a space that does not sit between two digits', () => {
    const receptor = q({ ...base, id: 'l', type: 'qroc', answer: '5-HT3' });
    expect(grade(receptor, { text: '5 HT3' })).toBe(true);
    expect(grade(receptor, { text: '5ht-3' })).toBe(true);
  });
});

describe('isEmpty', () => {
  it('is true when nothing was ticked or typed', () => {
    expect(isEmpty({ selected: [] })).toBe(true);
    expect(isEmpty({ text: '   ' })).toBe(true);
    expect(isEmpty({})).toBe(true);
  });

  it('is false once there is an answer, right or wrong', () => {
    expect(isEmpty({ selected: [1] })).toBe(false);
    expect(isEmpty({ text: '0' })).toBe(false);
  });
});

describe('isUnreadableNumber', () => {
  it('is true for a calculation answered with a unit or with words', () => {
    for (const text of ['50 L', '50 mL', '50 ou plus', 'sept', '0,17 h-1']) {
      expect(isUnreadableNumber(entier, { text })).toBe(true);
    }
  });

  it('is false for a plain number, right or wrong, and for an empty answer', () => {
    expect(isUnreadableNumber(entier, { text: '50' })).toBe(false);
    expect(isUnreadableNumber(entier, { text: '12,5' })).toBe(false);
    expect(isUnreadableNumber(entier, { text: '  ' })).toBe(false);
  });

  it('only concerns calculations', () => {
    expect(isUnreadableNumber(qroc, { text: 'volume de distribution' })).toBe(false);
    expect(isUnreadableNumber(qru, { selected: [0] })).toBe(false);
  });
});

describe('score', () => {
  it('counts correct answers out of the questions answered', () => {
    expect(score([true, false, true])).toEqual({ correct: 2, answered: 3 });
    expect(score([])).toEqual({ correct: 0, answered: 0 });
  });
});

describe('countLabel', () => {
  it('agrees with the number', () => {
    expect(countLabel(12, false)).toBe('12 questions');
    expect(countLabel(1, false)).toBe('1 question');
  });

  it('mentions the track only when one is chosen', () => {
    expect(countLabel(3, true)).toBe('3 questions pour votre filière');
    expect(countLabel(1, true)).toBe('1 question pour votre filière');
    expect(countLabel(0, true)).toBe('Aucune question pour votre filière');
    expect(countLabel(0, false)).toBe('Aucune question');
  });
});
