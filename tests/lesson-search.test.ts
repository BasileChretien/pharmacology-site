import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { lessonsUsing, matchesAll, queryReadings, queryTerms } from '../src/lib/lesson-search';
import { buildWordIndex, readingMinutes } from '../src/lib/lesson-text';
import { searchable } from '../src/lib/parcours';
import { reportUrl } from '../src/lib/report';

describe('what is looked for', () => {
  it('drops accents, small words and the plural', () => {
    expect(queryTerms("L'insuffisance du Cœur, bêtabloquants")).toEqual(['insuffisance', 'coeur', 'betabloquant']);
    expect(queryTerms('AINS')).toEqual(['ains']);
    expect(queryTerms('les')).toEqual(['les']);
    expect(queryTerms('  ')).toEqual([]);
  });

  it('leaves out small words, unless there is nothing else', () => {
    expect(queryTerms('allergie à la pénicilline')).toEqual(['allergie', 'penicilline']);
    expect(queryTerms('diabète de type 2')).toEqual(['diabete', 'type']);
    expect(queryTerms('à la')).toEqual(['a', 'la']);
  });

  it('finds a joined word written with a hyphen, and a word being typed', () => {
    expect(matchesAll('les betabloquants', queryTerms('bêta-bloquants'))).toBe(true);
    expect(matchesAll('antidepresseurs', queryTerms('anti-dépresseurs'))).toBe(true);
    expect(matchesAll("l'asthme", queryTerms('asth'))).toBe(true);
  });

  it('leaves out the words of a sentence or a question', () => {
    for (const small of ['mon', 'son', 'ses', 'mes', 'ces', 'cet', 'votre', 'sans', 'quand', 'comment']) {
      expect(queryTerms(`arrêter ${small} antidépresseur`), small).toEqual(['arreter', 'antidepresseur']);
    }
    expect(queryTerms("Pourquoi faut-il arrêter l'alcool ?")).toEqual(['arreter', 'alcool']);
    expect(queryTerms('du K')).toEqual(['k']);
  });

  it('keeps the worms, which are also a small word', () => {
    expect(queryTerms('traitement des vers')).toEqual(['traitement', 'vers']);
    expect(queryTerms("Puis-je boire de l'alcool ?")).toEqual(['boire', 'alcool']);
  });

  it('reads a word with its hyphen and without', () => {
    expect(queryReadings('co-trimoxazole')).toEqual([['cotrimoxazole'], ['trimoxazole']]);
    expect(queryReadings('bêta-bloquants')).toEqual([['betabloquant'], ['beta', 'bloquant']]);
    expect(queryReadings('asthme')).toEqual([['asthme']]);
  });

  it('rules no lesson out for a word of one or two letters', () => {
    expect(matchesAll('fluoroquinolones, cotrimoxazole', queryTerms('co-trimoxazole'))).toBe(true);
    expect(matchesAll('le paracetamol', queryTerms('paracétamol 1 g'))).toBe(true);
    expect(matchesAll("addiction a l'alcool : arreter", queryTerms("j'arrête l'alcool"))).toBe(true);
    expect(matchesAll('les antivitamines k', queryTerms('vitamine K'))).toBe(true);
  });

  it('takes a short term as a whole word', () => {
    expect(matchesAll('le linge, les mains', queryTerms('AINS'))).toBe(false);
    expect(matchesAll('les ains : fer et os', queryTerms('AINS fer'))).toBe(true);
    expect(matchesAll('fermer la porte', ['fer'])).toBe(false);
    expect(matchesAll('les vers', ['ver'])).toBe(true);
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

  it('does not take a short word for the start of another, unless it is only a start', () => {
    const texts = buildWordIndex([
      { slug: 'ains', source: 'Les AINS' },
      { slug: 'autre', source: 'ainsi' },
    ]);
    expect(lessonsUsing(texts, ['ains'])).toEqual(['ains']);
    expect(lessonsUsing(texts, ['ain'])).toEqual(['ains', 'autre']);
  });

  it('finds a phrase with a small word', () => {
    const texts = buildWordIndex([{ slug: 'x', source: 'allergie à la pénicilline, diabète de type 2' }]);
    expect(lessonsUsing(texts, queryTerms('allergie à la pénicilline'))).toEqual(['x']);
    expect(lessonsUsing(texts, queryTerms('diabète de type 2'))).toEqual(['x']);
  });

  it('leaves out the codes of the interactive parts', () => {
    const { words } = buildWordIndex([
      {
        slug: 'x',
        source:
          '<Bloc filieres="infirmier" titre="Soins"> <Explorer cases={[{ scene: "patch-depot", label: "Dose" }]} />',
      },
    ]);
    expect(Object.keys(words)).toEqual(['dose', 'soins']);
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

describe('the lessons of the site', () => {
  const lessonsDir = join(process.cwd(), 'content', 'lessons');
  const titles = readdirSync(lessonsDir).map(
    (slug) => /^title: "(.*)"\r?$/m.exec(readFileSync(join(lessonsDir, slug, 'index.mdx'), 'utf8'))?.[1] ?? '',
  );

  it('are each found by their title, by each of its words and inside a question', () => {
    expect(titles.filter((title) => title === '')).toEqual([]);
    const lost = titles.flatMap((title) => {
      const words = title.split(/[^\p{L}\p{N}-]+/u).filter(Boolean);
      return [title, ...words, `Quand et pourquoi faut-il mon ${title} ?`]
        .filter((query) => !matchesAll(searchable(title), queryTerms(query)))
        .map((query) => `${title} <- ${query}`);
    });
    expect(lost).toEqual([]);
  });
});
