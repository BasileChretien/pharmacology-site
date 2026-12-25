// @vitest-environment happy-dom
// The page of shared parcours, on its real markup.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { loadPlan, MODE_KEY, savePlan } from '../src/lib/exam';
import { mountParcours } from '../src/lib/parcours-dom';

const LESSONS = [
  ['clairance', 'Clairance'],
  ['demi-vie', 'Demi-vie'],
  ['heparines', 'Les héparines'],
];
const page = readFileSync(join(process.cwd(), 'src', 'pages', 'parcours', 'index.astro'), 'utf8').replace(
  /\r\n/g,
  '\n',
);
const MARKUP = page
  .slice(page.indexOf('<div id="parcours"'), page.indexOf('</Base>'))
  .replace(/<noscript>.*<\/noscript>/, '')
  .replace('data-base={base}', 'data-base="/site/"')
  .replace(
    /\{\s*lessons\.map[\s\S]*?\)\)\s*\}/,
    LESSONS.map(
      ([slug, title]) =>
        `<li><label><input type="checkbox" name="lecons" value="${slug}" data-title="${title}" /> ${title}</label></li>`,
    ).join(''),
  )
  .replace('maxlength={NAME_MAX}', '')
  .replace(/href=\{`\$\{base\}parcours\/`\}/, 'href="/site/parcours/"');

const now = new Date(2026, 11, 26, 10, 0);

function mount({
  hash = '',
  agree = true,
  copies = true,
  typed = '',
  store = localStorage as Storage | Record<string, never>,
} = {}) {
  window.location.hash = hash;
  document.body.innerHTML = MARKUP;
  const root = document.querySelector<HTMLElement>('#parcours')!;
  root.querySelector<HTMLInputElement>('#date-parcours')!.value = typed;
  const go = vi.fn();
  const ask = vi.fn(() => agree);
  const copy = vi.fn(() => (copies ? Promise.resolve() : Promise.reject(new Error('blocked'))));
  mountParcours(root, { store: store as Storage, go, ask, copy, now: () => now });
  const find = <T extends HTMLElement>(selector: string): T => root.querySelector<T>(selector)!;
  return {
    find,
    go,
    ask,
    copy,
    text: (selector: string) => find(selector).textContent ?? '',
    tick: (slug: string) => {
      const box = find<HTMLInputElement>(`input[value="${slug}"]`);
      box.checked = !box.checked;
      box.dispatchEvent(new Event('change'));
    },
    type: (selector: string, value: string) => {
      find<HTMLInputElement>(selector).value = value;
      find(selector).dispatchEvent(new Event('input'));
    },
    link: () => find<HTMLInputElement>('input[name="lien"]').value,
    chosen: () => [...root.querySelectorAll('.choisies li > span:first-child')].map((item) => item.textContent),
    prepare: () => find('.preparer').dispatchEvent(new Event('submit', { cancelable: true })),
  };
}

/** Goes to another part of the page, as a link or the Back button does. */
function visit(hash: string): void {
  window.location.hash = hash;
  window.dispatchEvent(new Event('hashchange'));
}

beforeEach(() => localStorage.clear());

describe('composing a parcours', () => {
  it('uses all of the page markup', () => {
    expect(MARKUP).not.toMatch(/[{}]/);
  });

  it('writes a link that opens the same lessons in the same order', () => {
    const { find, tick, type, link, chosen } = mount();
    expect(find('[data-vue="composer"]').hidden).toBe(false);
    expect(find('.lien').hidden).toBe(true);
    tick('heparines');
    tick('clairance');
    type('input[name="nom"]', 'Semestre 1');
    type('input[name="date"]', '2027-01-15');
    expect(chosen()).toEqual(['Les héparines', 'Clairance']);

    const opened = mount({ hash: new URL(link()).hash });
    expect(opened.find('[data-vue="lire"]').hidden).toBe(false);
    expect(opened.text('.nom')).toBe('Semestre 1');
    const links = [...opened.find('.lecons-parcours').querySelectorAll('a')];
    expect(links.map((a) => a.getAttribute('href'))).toEqual(['/site/lecons/heparines/', '/site/lecons/clairance/']);
    expect(opened.find('.manquantes').hidden).toBe(true);
    expect(opened.find<HTMLInputElement>('#date-partiel').value).toBe('2027-01-15');
  });

  it('moves and removes a lesson, and keeps the keyboard in the list', () => {
    const { find, tick, chosen, link, text } = mount();
    for (const [slug] of LESSONS) tick(slug!);
    find('.choisies li:nth-child(2) [data-action="monter"]').click();
    expect(chosen()).toEqual(['Demi-vie', 'Clairance', 'Les héparines']);
    // First place: "up" is off, the focus goes to "down" of the same lesson.
    expect(document.activeElement?.getAttribute('aria-label')).toBe('Descendre : Demi-vie');
    expect(text('.etat-parcours')).toBe('Demi-vie : position 1 sur 3.');
    find('.choisies li:nth-child(3) [data-action="retirer"]').click();
    expect(document.activeElement?.getAttribute('aria-label')).toBe('Retirer : Clairance');
    expect(find<HTMLInputElement>('input[value="heparines"]').checked).toBe(false);
    expect(link()).toContain('lecons=demi-vie.clairance');
  });

  it('keeps the choice when "Aller au contenu" changes the address', () => {
    const { find, tick, chosen } = mount();
    tick('clairance');
    window.location.hash = '#contenu';
    window.dispatchEvent(new Event('hashchange'));
    expect(chosen()).toEqual(['Clairance']);
    window.location.hash = '#n=1&lecons=heparines';
    window.dispatchEvent(new Event('hashchange'));
    expect(find('[data-vue="lire"]').hidden).toBe(false);
  });

  it('gives the composition back when the reader returns from the preview', () => {
    const { find, tick, type, link, chosen } = mount();
    tick('heparines');
    tick('clairance');
    type('input[name="nom"]', 'Semestre 1');
    const preview = new URL(link()).hash;
    visit(preview);
    expect(find('[data-vue="lire"]').hidden).toBe(false);
    visit('');
    expect(find('[data-vue="composer"]').hidden).toBe(false);
    expect(chosen()).toEqual(['Les héparines', 'Clairance']);
    expect(find<HTMLInputElement>('input[name="nom"]').value).toBe('Semestre 1');
    visit(preview);
    expect(find('[data-vue="lire"]').hidden).toBe(false);
  });

  it('keeps the changes to a copy after "Aller au contenu" and Back', () => {
    const hash = '#n=1&t=9&lecons=clairance';
    const { find, tick, chosen } = mount({ hash });
    find('.modifier').click();
    tick('heparines');
    visit('#contenu');
    visit(hash);
    expect(find('[data-vue="composer"]').hidden).toBe(false);
    expect(chosen()).toEqual(['Clairance', 'Les héparines']);
  });

  it('gives a changed copy back when the reader returns from its preview', () => {
    const hash = '#n=1&t=9&lecons=clairance';
    const { find, tick, link, chosen } = mount({ hash });
    find('.modifier').click();
    tick('heparines');
    visit(new URL(link()).hash);
    expect(find('[data-vue="lire"]').hidden).toBe(false);
    visit(hash);
    expect(find('[data-vue="composer"]').hidden).toBe(false);
    expect(chosen()).toEqual(['Clairance', 'Les héparines']);
  });

  it('gives the composition back when it was left after "Aller au contenu"', () => {
    const { find, tick, link, chosen } = mount();
    visit('#contenu');
    tick('clairance');
    const preview = new URL(link()).hash;
    visit(preview);
    visit('#contenu');
    expect(find('[data-vue="composer"]').hidden).toBe(false);
    expect(chosen()).toEqual(['Clairance']);
    visit(preview);
    expect(find('[data-vue="lire"]').hidden).toBe(false);
  });

  it('starts empty where the browser puts back what was typed before a reload', () => {
    const { find, tick, link } = mount({ typed: '2027-01-15' });
    expect(find<HTMLInputElement>('#date-parcours').value).toBe('');
    tick('clairance');
    expect(link()).not.toContain('date=');
  });

  it('opens the preview of a copy left unchanged', () => {
    const { find } = mount({ hash: '#n=1&t=9&lecons=clairance' });
    find('.modifier').click();
    find('.apercu-lien').click();
    expect(find('[data-vue="lire"]').hidden).toBe(false);
    expect(document.activeElement).toBe(find('.nom'));
  });

  it('filters by title without losing what is ticked', () => {
    const { find, tick, type, text, chosen } = mount();
    tick('clairance');
    type('input[name="filtre"]', 'HEPARINE');
    const hidden = (slug: string): boolean => find(`input[value="${slug}"]`).closest('li')!.hasAttribute('hidden');
    expect([hidden('clairance'), hidden('heparines')]).toEqual([true, false]);
    expect(text('.nombre-filtre')).toBe('1 leçon affichée.');
    expect(chosen()).toEqual(['Clairance']);
  });

  it('says the link was copied, or selects it when the browser refuses', async () => {
    const good = mount();
    good.tick('clairance');
    good.find('.copier').click();
    await Promise.resolve();
    expect(good.copy).toHaveBeenCalledWith(good.link());
    expect(good.text('.etat-parcours')).toBe('Lien copié.');

    const bad = mount({ copies: false });
    bad.tick('clairance');
    bad.find('.copier').click();
    await new Promise((done) => setTimeout(done));
    expect(bad.text('.etat-parcours')).toMatch(/n'a pas pu être copié/);
    expect(document.activeElement).toBe(bad.find('input[name="lien"]'));
  });
});

describe('opening a parcours', () => {
  it('shows a hostile name as text', () => {
    const { find, text } = mount({
      hash: `#n=1&nom=${encodeURIComponent('<img src=x onerror=alert(1)>')}&lecons=clairance`,
    });
    expect(find('.nom').children).toHaveLength(0);
    expect(text('.nom')).toBe('<img src=x onerror=alert(1)>');
  });

  it('says how many lessons are missing', () => {
    const { find, text } = mount({ hash: '#n=3&lecons=clairance.demi' });
    expect(find('.manquantes').hidden).toBe(false);
    expect(text('.manquantes')).toMatch(/^2 leçons de ce parcours manquent/);
  });

  it('falls back to composing when no lesson is known', () => {
    const { find, text } = mount({ hash: '#n=1&lecons=inconnue' });
    expect(find('[data-vue="composer"]').hidden).toBe(false);
    expect(find('.lien-perdu').hidden).toBe(false);
    expect(text('.lien-perdu')).toMatch(/aucune leçon connue/);
    expect(mount().find('.lien-perdu').hidden).toBe(true);
  });

  it('drops the message about a bad link once a good one is opened', () => {
    const { find } = mount({ hash: '#n=12' });
    expect(find('.lien-perdu').hidden).toBe(false);
    visit('#n=1&t=9&lecons=clairance');
    find('.modifier').click();
    expect(find('.lien-perdu').hidden).toBe(true);
  });

  it('says so when the link was cut before its lessons', () => {
    expect(mount({ hash: '#n=12&nom=Semestre+1' }).find('.lien-perdu').hidden).toBe(false);
  });

  it('prepares the exam and opens the review page on it', () => {
    const { prepare, go, ask } = mount({ hash: '#n=2&date=2027-01-15&lecons=heparines.clairance' });
    prepare();
    expect(loadPlan(localStorage)).toEqual({ lessons: ['heparines', 'clairance'], date: '2027-01-15' });
    expect(localStorage.getItem(MODE_KEY)).toBe('exam');
    expect(ask).not.toHaveBeenCalled();
    expect(go).toHaveBeenCalledWith('/site/revision/');
  });

  it('never replaces another saved exam without asking', () => {
    const mine = { lessons: ['demi-vie'], date: '2027-02-01' };
    savePlan(localStorage, mine);
    const hash = '#n=1&date=2027-01-15&lecons=clairance';
    const refused = mount({ hash, agree: false });
    refused.prepare();
    expect(refused.ask).toHaveBeenCalledTimes(1);
    expect(loadPlan(localStorage)).toEqual(mine);
    expect(refused.go).not.toHaveBeenCalled();
    mount({ hash }).prepare();
    expect(loadPlan(localStorage)?.lessons).toEqual(['clairance']);
  });

  it('asks for a date when there is none or it has passed', () => {
    const none = mount({ hash: '#n=1&lecons=clairance' });
    none.prepare();
    expect(none.text('.message-partiel')).toBe('Donnez la date du partiel.');
    const past = mount({ hash: '#n=1&date=2026-12-01&lecons=clairance' });
    expect(past.text('.message-partiel')).toMatch(/est passée/);
    expect(past.find<HTMLInputElement>('#date-partiel').value).toBe('');
    past.prepare();
    expect(past.go).not.toHaveBeenCalled();
  });

  it('still shows the lessons when storage is blocked, and says the exam was not saved', () => {
    const { prepare, go, text } = mount({ hash: '#n=1&date=2027-01-15&lecons=clairance', store: {} });
    prepare();
    expect(text('.message-partiel')).toMatch(/n'a pas pu être enregistré/);
    expect(go).not.toHaveBeenCalled();
  });

  it('starts a copy from the parcours received', () => {
    const { find, chosen } = mount({ hash: '#n=2&nom=Caen&lecons=heparines.clairance' });
    find('.modifier').click();
    expect(find('[data-vue="lire"]').hidden).toBe(true);
    expect(chosen()).toEqual(['Les héparines', 'Clairance']);
    expect(find<HTMLInputElement>('input[name="nom"]').value).toBe('Caen');
    expect(document.activeElement).toBe(find('.titre-composer'));
  });
});
