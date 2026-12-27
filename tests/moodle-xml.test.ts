import { describe, expect, it } from 'vitest';
import { toMoodleXml, type ExportLesson } from '../src/lib/moodle-xml';
import { grade } from '../src/lib/quiz';
import { questionSchema, type Question } from '../src/lib/schemas';

const lesson: ExportLesson = {
  slug: 'clairance',
  title: 'Clairance et demi-vie',
  draft: false,
  sources: [
    { id: 's1', title: 'Source <une>', url: 'https://example.org/a?b=1&c=2' },
    { id: 's2', title: 'Source deux' },
  ],
  credit: {
    author: 'A. Dupont',
    licence: { name: 'Licence exemple', url: 'https://example.org/licence' },
    url: 'https://example.org/lecons/clairance/',
  },
};

const q = (input: object): Question => questionSchema.parse(input);

const qru = q({
  id: 'q1',
  type: 'qru',
  tracks: ['all'],
  stem: 'Vrai si a < b & c ?',
  options: [{ text: 'Oui', correct: true }, { text: 'Non' }, { text: 'Peut-être' }],
  explanation: 'Parce que.',
  sources: ['s1'],
});
const qrm = q({
  id: 'q2',
  type: 'qrm',
  tracks: ['medecine', 'pharmacie'],
  stem: 'Lesquelles ?',
  options: [
    { text: 'A', correct: true },
    { text: 'B', correct: true },
    { text: 'C', correct: true },
    { text: 'D' },
  ],
  explanation: 'A, B et C.',
  sources: ['s1', 's2'],
});
const calcul = q({
  id: 'q3',
  type: 'calcul',
  tracks: ['all'],
  stem: 'Demi-vie en heures ?',
  answer: '6,9',
  explanation: '0,693 × 40 / 4.',
  sources: ['s2'],
});
const qroc = q({
  id: 'q4',
  type: 'qroc',
  tracks: ['all'],
  stem: 'Quel paramètre fixe la dose de charge ?',
  answer: 'volume de distribution',
  explanation: 'Dose de charge = Vd × concentration visée.',
  sources: ['s2'],
});

const xml = toMoodleXml(lesson, [qru, qrm, calcul, qroc]);
const block = (id: string): string => {
  const start = xml.indexOf(`<text>clairance · ${id}</text>`);
  return xml.slice(xml.lastIndexOf('<question', start), xml.indexOf('</question>', start));
};

describe('toMoodleXml: file', () => {
  it('starts with the XML declaration on the first line and wraps questions in quiz', () => {
    expect(xml.startsWith('<?xml version="1.0" encoding="UTF-8"?>\n<quiz>')).toBe(true);
    expect(xml.trimEnd().endsWith('</quiz>')).toBe(true);
  });

  it('declares a category named after the lesson', () => {
    expect(xml).toContain('<question type="category">');
    expect(xml).toContain('<text>$course$/top/Pharmacologie/Clairance et demi-vie</text>');
  });

  it('doubles a slash in the lesson title so that it does not create a sub-category', () => {
    const out = toMoodleXml({ ...lesson, title: 'Pic/résiduelle' }, [qru]);
    expect(out).toContain('$course$/top/Pharmacologie/Pic//résiduelle');
  });

  it('writes one question per input, plus the category', () => {
    expect(xml.match(/<question /g)).toHaveLength(5);
  });

  it('is well formed: every opened element is closed', () => {
    const stripped = xml.replace(/<!\[CDATA\[[\s\S]*?\]\]>/g, '').replace(/<\?xml[^>]*\?>/, '');
    const stack: string[] = [];
    for (const match of stripped.matchAll(/<(\/?)([a-zA-Z_]+)[^>]*?(\/?)>/g)) {
      const [, closing, name, selfClosing] = match;
      if (selfClosing) continue;
      if (closing) expect(stack.pop()).toBe(name);
      else stack.push(name!);
    }
    expect(stack).toEqual([]);
  });
});

describe('toMoodleXml: credit', () => {
  it('names the lesson, the author and the licence in every question', () => {
    const line =
      '<p>Question tirée de la leçon « <a href="https://example.org/lecons/clairance/">Clairance et demi-vie</a> », ' +
      'de A. Dupont, sous licence <a href="https://example.org/licence">Licence exemple</a>.</p>';
    for (const id of ['q1', 'q2', 'q3', 'q4']) {
      expect(block(id).split('<generalfeedback')[1]).toContain(line);
    }
  });

  it('claims no licence and no address when there is none', () => {
    const out = toMoodleXml({ ...lesson, credit: { author: 'A. Dupont', licence: null, url: null } }, [calcul]);
    expect(out).toContain('« Clairance et demi-vie », de A. Dupont.</p>');
  });
});

describe('toMoodleXml: single choice', () => {
  const text = block('q1');

  it('is a single-answer multichoice with one full-credit answer', () => {
    expect(text).toContain('<question type="multichoice">');
    expect(text).toContain('<single>true</single>');
    expect(text.match(/fraction="100"/g)).toHaveLength(1);
    expect(text.match(/fraction="0"/g)).toHaveLength(2);
  });

  it('escapes HTML in the stem inside a CDATA section', () => {
    expect(text).toContain('<![CDATA[<p>Vrai si a &lt; b &amp; c ?</p>]]>');
  });

  it('puts the explanation and its sources in the general feedback', () => {
    expect(text).toContain('<generalfeedback format="html">');
    expect(text).toContain('Parce que.');
    expect(text).toContain('<a href="https://example.org/a?b=1&amp;c=2">Source &lt;une&gt;</a>');
  });

  it('tags the question with its tracks', () => {
    expect(text).toContain('<tag><text>all</text></tag>');
  });
});

describe('toMoodleXml: multiple choice', () => {
  const text = block('q2');

  it('shares full credit between correct answers and penalises wrong ones equally', () => {
    expect(text).toContain('<single>false</single>');
    expect(text.match(/fraction="33\.33333"/g)).toHaveLength(3);
    expect(text.match(/fraction="-33\.33333"/g)).toHaveLength(1);
  });

  it('lists every source of the question', () => {
    expect(text).toContain('Source deux');
    expect(text).toContain('Source &lt;une&gt;');
  });
});

describe('toMoodleXml: numerical and short answer', () => {
  it('writes a French decimal with a point and a tolerance of half the last digit', () => {
    const text = block('q3');
    expect(text).toContain('<question type="numerical">');
    expect(text).toContain('<text>6.9</text>');
    expect(text).toContain('<tolerance>0.05</tolerance>');
  });

  it('gives an integer answer no tolerance', () => {
    const out = toMoodleXml(lesson, [q({ ...calcul, answer: '50' })]);
    expect(out).toContain('<text>50</text>');
    expect(out).toContain('<tolerance>0</tolerance>');
  });

  it('refuses a calculation whose answer is not a number', () => {
    expect(() => toMoodleXml(lesson, [q({ ...calcul, answer: 'beaucoup' })])).toThrow(/q3/);
  });

  it('writes a short answer that ignores case', () => {
    const text = block('q4');
    expect(text).toContain('<question type="shortanswer">');
    expect(text).toContain('<usecase>0</usecase>');
    expect(text).toContain('<text>volume de distribution</text>');
  });

  it('accepts the article before a short answer, as the site does', () => {
    const answers = (expected: string): string[] => {
      const out = toMoodleXml(lesson, [q({ ...qroc, answer: expected })]);
      expect(out).not.toMatch(/<answer fraction="(?!100")/);
      return [...out.matchAll(/<answer fraction="100"[^>]*>\s*<text>([^<]*)<\/text>/g)].map((m) => m[1]!);
    };
    const elided = answers('antithrombine');
    expect(elided[0]).toBe('antithrombine');
    expect(elided).toEqual(expect.arrayContaining(["l'antithrombine", 'l’antithrombine', "d'antithrombine"]));
    expect(elided).not.toContain('le antithrombine');
    const factor = answers('facteur VII');
    expect(factor[0]).toBe('facteur VII');
    expect(factor).toEqual(expect.arrayContaining(['le facteur VII', 'facteur 7', 'du facteur 7']));
    expect(factor).not.toContain("l'facteur VII");
    expect(new Set(factor).size).toBe(factor.length);
    // Nothing the export accepts is refused on the site.
    for (const [expected, forms] of [['antithrombine', elided], ['facteur VII', factor]] as const) {
      for (const text of forms) expect(grade(q({ ...qroc, answer: expected }), { text })).toBe(true);
    }
  });
});

describe('toMoodleXml: drafts and odd text', () => {
  it('marks every question of a draft lesson', () => {
    const out = toMoodleXml({ ...lesson, draft: true }, [qru]);
    expect(out).toContain('$course$/top/Pharmacologie/BROUILLON - Clairance et demi-vie');
    expect(out).toContain('<tag><text>brouillon</text></tag>');
    expect(out).toContain('Brouillon non relu');
  });

  it('cannot be broken out of a CDATA section', () => {
    const out = toMoodleXml(lesson, [q({ ...qroc, explanation: 'fin ]]> <script>' })]);
    expect(out).not.toContain(']]> <script>');
    expect(out).toContain('&lt;script&gt;');
  });

  it('refuses more correct options than Moodle has grade steps for', () => {
    const options = Array.from({ length: 11 }, (_, i) => ({ text: `o${i}`, correct: true }));
    expect(() => toMoodleXml(lesson, [q({ ...qrm, options })])).toThrow(/q2/);
  });
});
