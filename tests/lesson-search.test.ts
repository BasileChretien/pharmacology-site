import { describe, expect, it } from 'vitest';
import { lessonsUsing, matchesAll, queryTerms } from '../src/lib/lesson-search';
import { buildWordIndex, readingMinutes } from '../src/lib/lesson-text';
import { reportUrl } from '../src/lib/report';

describe('what is looked for', () => {
  it('drops accents, small words and the plural', () => {
    expect(queryTerms("L'insuffisance du Cœur, bêtabloquants")).toEqual(['insuffisance', 'coeur', 'betabloquant']);
    expect(queryTerms('AINS')).toEqual(['ains']);
    expect(queryTerms('les')).toEqual(['les']);
    expect(queryTerms('  ')).toEqual([]);
  });

  it('finds a term inside a longer word of the title', () => {
    expect(matchesAll('antiepileptiques : bien choisir', ['epileptique', 'choisir'])).toBe(true);
    expect(matchesAll('antiepileptiques', ['epileptique', 'grossesse'])).toBe(false);
  });
});

describe('the words of the lessons', () => {
  const index = buildWordIndex([
    {
      slug: 'asthme',
      source: 'Le bisoprolol est évité. [lien](../bisoprolol/) <Verif question="Et le salbutamol ?" />',
    },
    { slug: 'coeur', source: 'Bisoprolol, bisoprolol et carvédilol.' },
  ]);

  it('puts the lesson that speaks of it most first', () => {
    expect(lessonsUsing(index, ['bisoprolol'])).toEqual(['coeur', 'asthme']);
    expect(lessonsUsing(index, ['carvedi', 'biso'])).toEqual(['coeur']);
  });

  it('puts a rare word before a common one', () => {
    const texts = buildWordIndex([
      { slug: 'general', source: `${'médicament '.repeat(50)} asthme` },
      { slug: 'asthme', source: `${'médicament '.repeat(10)} ${'asthme '.repeat(10)}` },
    ]);
    expect(lessonsUsing(texts, ['medicament', 'asthme'])).toEqual(['asthme', 'general']);
  });

  it('reads the text of the interactive parts, not their settings', () => {
    expect(lessonsUsing(index, ['salbutamol'])).toEqual(['asthme']);
    expect(lessonsUsing(index, ['question'])).toEqual([]);
    expect(lessonsUsing(index, ['verif'])).toEqual([]);
  });

  it('answers nothing to no term, a short one or an unknown one', () => {
    for (const terms of [[], ['bi'], ['zzz']]) expect(lessonsUsing(index, terms)).toEqual([]);
  });
});

describe('reading time', () => {
  it('counts the text and not the interactive parts', () => {
    const text = 'mot '.repeat(600);
    expect(readingMinutes(text)).toBe(3);
    expect(readingMinutes(`${text}<Verif question="${text}" options={[{ text: 'a > b', ok: true }]} />\n`)).toBe(3);
    expect(readingMinutes(`<Bloc filieres="all">\n${text}</Bloc>`)).toBe(3);
    expect(readingMinutes('')).toBe(1);
  });
});

describe('the link that reports an error', () => {
  it('opens an issue that names the lesson', () => {
    const url = new URL(reportUrl('AINS & cœur', 'https://example.test/lecons/ains/'));
    expect(url.pathname).toMatch(/\/issues\/new$/);
    expect(url.searchParams.get('title')).toBe('Erreur dans la leçon « AINS & cœur »');
    expect(url.searchParams.get('body')).toContain('https://example.test/lecons/ains/');
  });
});
