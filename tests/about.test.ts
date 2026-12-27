// The page "À propos" must not present an open decision as settled, nor a draft as reviewed.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  ABOUT,
  type AboutFacts,
  HOST,
  interestsText,
  lessonCredit,
  openAboutPoints,
  publisherText,
  reviewText,
} from '../src/lib/about';
import { PRIVACY } from '../src/lib/privacy';

const read = (...path: string[]): string => readFileSync(join(process.cwd(), ...path), 'utf8');
const PAGE = read('src', 'pages', 'a-propos', 'index.astro');

const OPEN: AboutFacts = { author: 'A. Dupont', contact: null, licence: null, publisher: null, interests: null };
const SETTLED: AboutFacts = {
  author: 'A. Dupont',
  contact: 'contact@example.org',
  licence: { name: 'Licence exemple', url: 'https://example.org/licence' },
  publisher: 'non-professional',
  interests: 'Aucun lien à déclarer.',
};

describe('what is not settled', () => {
  it('is listed, and never presented as done', () => {
    expect(openAboutPoints(OPEN)).toHaveLength(4);
    expect(publisherText(OPEN)).toContain('ne sont pas encore fixées');
    expect(publisherText(OPEN)).not.toContain('non professionnel');
    expect(interestsText(OPEN)).toContain("n'a pas encore publié");
  });

  it('gives way to the facts once they are known', () => {
    expect(openAboutPoints(SETTLED)).toEqual([]);
    expect(publisherText(SETTLED)).toContain('à titre non professionnel');
    expect(interestsText(SETTLED)).toBe('Aucun lien à déclarer.');
  });

  it('is the same author and contact as on the privacy page', () => {
    expect([ABOUT.author, ABOUT.contact]).toEqual([PRIVACY.controller, PRIVACY.contact]);
  });
});

describe('how far the review has got', () => {
  it('says that nothing is published when no lesson is shown', () => {
    expect(reviewText([])).toContain("Aucune leçon n'est encore publiée");
  });

  it('calls every lesson a draft while none was read', () => {
    const text = reviewText(['drafted', 'drafted']);
    expect(text).toContain('2 leçons');
    expect(text).toContain("Aucune n'a encore été relue par l'auteur");
  });

  it('counts a lesson read by a colleague as read by the author too', () => {
    expect(reviewText(['drafted', 'drafted', 'author-checked', 'peer-checked'])).toBe(
      "Cette version du site montre 4 leçons. L'auteur en a relu 2 ; un confrère en a relu 1. Les 2 autres sont des brouillons, à ne pas utiliser pour réviser.",
    );
  });

  it('speaks of no draft once all are read, and of a single one in the singular', () => {
    expect(reviewText(['author-checked'])).toBe(
      "Cette version du site montre 1 leçon. L'auteur en a relu 1 ; aucune n'a encore été relue par un confrère.",
    );
    expect(reviewText(['author-checked', 'drafted'])).toContain('La dernière est un brouillon');
  });
});

describe('the licence', () => {
  it('is the one confirmed, on the page, on the teachers page and in the repository', () => {
    expect(ABOUT.licence?.name).toBe('CC BY-NC-SA 4.0');
    expect(ABOUT.licence?.url).toContain('/licenses/by-nc-sa/4.0/');
    expect(openAboutPoints(ABOUT).join(' ')).not.toContain('licence');
    const teachers = read('src', 'pages', 'enseignants', 'index.astro');
    expect(teachers).toContain('ABOUT.licence.url');
    expect(teachers).toContain('a-propos/#reutiliser');
    const reuse = PAGE.split('id="reutiliser"')[1]!.replace(/\s+/g, ' ');
    expect(reuse).toContain('{ABOUT.licence.name}');
    for (const condition of ['Citer la source', 'usage commercial', 'Garder la même licence', 'restriction']) {
      expect(reuse).toContain(condition);
    }
    expect(read('README.md')).toContain('CC BY-NC-SA 4.0');
  });
});

describe('the credit in a downloaded file', () => {
  it('gives the public address of the lesson, under the path of the site', () => {
    expect(lessonCredit('clairance', new URL('https://example.org'), '/depot/')).toEqual({
      author: ABOUT.author,
      licence: ABOUT.licence,
      url: 'https://example.org/depot/lecons/clairance/',
    });
  });

  it('is shown at the foot of a SCORM package', () => {
    const page = read('src', 'pages', 'scorm', '[slug].astro');
    expect(page).toContain('lessonCredit(lesson.slug, Astro.site, import.meta.env.BASE_URL)');
    const line = page.split('<p slot="credit">')[1]!;
    for (const part of ['credit.url', 'credit.author', 'credit.licence.url', 'credit.licence.name']) {
      expect(line).toContain(`{${part}}`);
    }
    expect(read('src', 'layouts', 'Bare.astro').split('<footer')[1]).toContain('<slot name="credit" />');
  });

  it('gives no address when the build has none', () => {
    expect(lessonCredit('clairance', undefined, '/').url).toBeNull();
  });
});

describe('the page', () => {
  it('is linked from the footer of every page', () => {
    expect(read('src', 'layouts', 'Base.astro').split('<footer')[1]).toContain('`${base}a-propos/`');
  });

  it('names the host with its address, and the part of AI', () => {
    expect(HOST.address).toContain('San Francisco');
    expect(PAGE).toContain('{HOST.name}, {HOST.address}');
    expect(PAGE).toContain('Claude, une intelligence artificielle');
  });

  it('keeps a space before a link that starts a line', () => {
    expect(PAGE).not.toMatch(/[^\s>}]\r?\n\s*<a\b/);
  });
});
