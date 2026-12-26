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
const RECEIVED = '#n=1&t=9&lecons=clairance';

/** The history of a tab: a link adds an entry with no state, Back and Forward give theirs back. */
class FakeBrowser {
  private entries: { hash: string; state: unknown }[] = [];
  private at = -1;

  constructor(hash: string) {
    this.add(hash, null);
  }

  get state(): unknown {
    return this.entries[this.at]!.state;
  }

  replaceState(state: unknown): void {
    this.entries[this.at]!.state = structuredClone(state);
  }

  pushState(state: unknown, _: string, url?: string | URL | null): void {
    this.add(new URL(String(url), window.location.href).hash, state);
  }

  /** Follows a link of the page. */
  follow(hash: string): void {
    this.add(hash, null);
    this.tell();
  }

  go(step: number): void {
    this.at += step;
    this.place();
    this.tell();
  }

  private add(hash: string, state: unknown): void {
    this.entries = [...this.entries.slice(0, this.at + 1), { hash, state }];
    this.at += 1;
    this.place();
  }

  private place(): void {
    window.history.replaceState(null, '', `/site/parcours/${this.entries[this.at]!.hash}`);
  }

  private tell(): void {
    window.dispatchEvent(new Event('popstate'));
    window.dispatchEvent(new Event('hashchange'));
  }
}

let browser: FakeBrowser;
const visit = (hash: string): void => browser.follow(hash);
const back = (): void => browser.go(-1);
const forward = (): void => browser.go(1);

/** What the page listens to on the window: a reload ends it, as it ends the page. */
let listening: [string, EventListener][] = [];

function mount({
  hash = '',
  agree = true,
  copies = true,
  typed = '',
  reload = false,
  markup = MARKUP,
  store = localStorage as Storage | Record<string, never>,
  tab = sessionStorage as Storage | Record<string, never>,
} = {}) {
  if (!reload) browser = new FakeBrowser(hash);
  document.body.innerHTML = markup;
  const root = document.querySelector<HTMLElement>('#parcours')!;
  root.querySelector<HTMLInputElement>('#date-parcours')!.value = typed;
  const go = vi.fn();
  const ask = vi.fn(() => agree);
  const copy = vi.fn(() => (copies ? Promise.resolve() : Promise.reject(new Error('blocked'))));
  for (const [type, listener] of listening) window.removeEventListener(type, listener);
  const listen = vi.spyOn(window, 'addEventListener');
  mountParcours(root, {
    store: store as Storage,
    tab: tab as Storage,
    go,
    ask,
    copy,
    now: () => now,
    history: browser,
  });
  listening = listen.mock.calls.map(([type, listener]) => [type, listener as EventListener]);
  listen.mockRestore();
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
      find(selector).dispatchEvent(new Event('change'));
    },
    link: () => find<HTMLInputElement>('input[name="lien"]').value,
    chosen: () => [...root.querySelectorAll('.choisies li > span:first-child')].map((item) => item.textContent),
    prepare: () => find('.preparer').dispatchEvent(new Event('submit', { cancelable: true })),
  };
}

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
});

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

  it('keeps the choice when "Aller au contenu" changes the address, and on Back', () => {
    const { find, tick, chosen } = mount();
    tick('clairance');
    visit('#contenu');
    expect(chosen()).toEqual(['Clairance']);
    tick('demi-vie');
    back();
    expect(chosen()).toEqual(['Clairance', 'Demi-vie']);
    visit('#n=1&lecons=heparines');
    expect(find('[data-vue="lire"]').hidden).toBe(false);
  });

  it('gives the composition back when the reader returns from the preview', () => {
    const { find, tick, type, chosen } = mount();
    tick('heparines');
    tick('clairance');
    type('input[name="nom"]', 'Semestre 1');
    find('.apercu-lien').click();
    expect(find('[data-vue="lire"]').hidden).toBe(false);
    expect(document.activeElement).toBe(find('.nom'));
    back();
    expect(find('[data-vue="composer"]').hidden).toBe(false);
    expect(document.activeElement).toBe(find('.titre-composer'));
    expect(chosen()).toEqual(['Les héparines', 'Clairance']);
    expect(find<HTMLInputElement>('input[name="nom"]').value).toBe('Semestre 1');
    forward();
    expect(find('[data-vue="lire"]').hidden).toBe(false);
  });

  it('gives a changed copy back, even through "Aller au contenu"', () => {
    const { find, tick, chosen } = mount({ hash: RECEIVED });
    find('.modifier').click();
    tick('heparines');
    visit('#contenu');
    find('.apercu-lien').click();
    for (const step of [back, back]) {
      step();
      expect(find('[data-vue="composer"]').hidden).toBe(false);
      expect(chosen()).toEqual(['Clairance', 'Les héparines']);
    }
  });

  it('stays on the preview when "Aller au contenu" is used there', () => {
    const { find, tick } = mount();
    visit('#contenu');
    tick('clairance');
    find('.apercu-lien').click();
    visit('#contenu');
    expect(find('[data-vue="lire"]').hidden).toBe(false);
    back();
    expect(find('[data-vue="lire"]').hidden).toBe(false);
    back();
    expect(find('[data-vue="composer"]').hidden).toBe(false);
  });

  it('keeps two copies apart', () => {
    const { find, tick, chosen } = mount({ hash: RECEIVED });
    find('.modifier').click();
    tick('heparines');
    visit('#n=1&t=8&lecons=demi-vie');
    find('.modifier').click();
    find('.apercu-lien').click();
    back();
    expect(chosen()).toEqual(['Demi-vie']);
    back();
    expect(chosen()).toEqual(['Clairance', 'Les héparines']);
  });

  it('opens the preview of a copy left unchanged, and Back returns to the copy', () => {
    const { find } = mount({ hash: RECEIVED });
    find('.modifier').click();
    find('.apercu-lien').click();
    expect(find('[data-vue="lire"]').hidden).toBe(false);
    back();
    expect(find('[data-vue="composer"]').hidden).toBe(false);
  });

  it('gives the whole composition back after a reload', () => {
    const first = mount();
    first.tick('heparines');
    first.type('input[name="date"]', '2027-01-15');
    const again = mount({ reload: true });
    expect(again.chosen()).toEqual(['Les héparines']);
    expect(again.find<HTMLInputElement>('#date-parcours').value).toBe('2027-01-15');
  });

  it('gives back after a reload what was changed under another address of the same composition', () => {
    const { tick } = mount();
    tick('clairance');
    visit('#contenu');
    tick('demi-vie');
    back();
    expect(mount({ reload: true }).chosen()).toEqual(['Clairance', 'Demi-vie']);
  });

  it('never puts an older state of a composition over a newer one', () => {
    const { find, tick } = mount();
    tick('clairance');
    visit('#contenu');
    tick('demi-vie');
    find('.apercu-lien').click();
    const again = mount({ reload: true });
    browser.go(-2);
    expect(again.chosen()).toEqual(['Clairance', 'Demi-vie']);
    // A change made there adds to the newer state, and Forward keeps it.
    again.tick('heparines');
    forward();
    expect(again.chosen()).toEqual(['Clairance', 'Demi-vie', 'Les héparines']);
  });

  it('keeps a name typed just before Back', () => {
    vi.useFakeTimers();
    try {
      const { find } = mount({ hash: RECEIVED });
      find('.modifier').click();
      visit(RECEIVED);
      back();
      find<HTMLInputElement>('input[name="nom"]').value = 'Semestre 1';
      find('input[name="nom"]').dispatchEvent(new Event('input'));
      forward();
      vi.advanceTimersByTime(1000);
      const again = mount({ reload: true });
      back();
      expect(again.find<HTMLInputElement>('input[name="nom"]').value).toBe('Semestre 1');
    } finally {
      vi.useRealTimers();
    }
  });

  it('works without storage for the tab', () => {
    mount({ tab: {} }).tick('clairance');
    expect(mount({ reload: true, tab: {} }).chosen()).toEqual(['Clairance']);
  });

  it('keeps an unchanged copy when the browser refuses one more history entry', () => {
    const { find } = mount({ hash: RECEIVED });
    find('.modifier').click();
    vi.spyOn(browser, 'pushState').mockImplementation(() => {});
    const click = new MouseEvent('click', { cancelable: true });
    find('.apercu-lien').dispatchEvent(click);
    // Following the link would replace the entry of the composition.
    expect(click.defaultPrevented).toBe(true);
    expect(find('.etat-parcours').textContent).toContain('Réessayez');
    expect(find('[data-vue="composer"]').hidden).toBe(false);
    expect(browser.state).toMatchObject({ parcours: { kind: 'composer' } });
  });

  it('keeps a name still being typed when the page reloads', () => {
    vi.useFakeTimers();
    try {
      const { find } = mount();
      find<HTMLInputElement>('input[name="nom"]').value = 'Semestre 1';
      find('input[name="nom"]').dispatchEvent(new Event('input'));
      vi.advanceTimersByTime(1000);
      expect(mount({ reload: true }).find<HTMLInputElement>('input[name="nom"]').value).toBe('Semestre 1');
    } finally {
      vi.useRealTimers();
    }
  });

  it.each([
    [
      'with an error',
      () => {
        throw new Error('too many');
      },
    ],
    ['silently', () => {}],
  ])('lets the browser follow the preview link when it refuses a history entry %s', (_, refuse) => {
    const { find, tick } = mount();
    tick('clairance');
    vi.spyOn(browser, 'pushState').mockImplementation(refuse);
    const click = new MouseEvent('click', { cancelable: true });
    find('.apercu-lien').dispatchEvent(click);
    expect(click.defaultPrevented).toBe(false);
  });

  it('starts empty where the browser puts back typed text alone', () => {
    const { find, tick, link } = mount({ typed: '2027-01-15' });
    expect(find<HTMLInputElement>('#date-parcours').value).toBe('');
    tick('clairance');
    expect(link()).not.toContain('date=');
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
    back();
    expect(find('.lien-perdu').hidden).toBe(false);
  });

  it('reads an unusable link again after a reload, for the site may know its lesson by then', () => {
    const hash = '#n=1&t=8&lecons=nouvelle';
    expect(mount({ hash }).find('.lien-perdu').hidden).toBe(false);
    expect(mount({ reload: true }).find('.lien-perdu').hidden).toBe(false);
    const updated = MARKUP.replace(
      '<ul class="cases cases-parcours">',
      '$&<li><input type="checkbox" name="lecons" value="nouvelle" data-title="Nouvelle" /></li>',
    );
    const after = mount({ reload: true, markup: updated });
    expect(after.find('[data-vue="lire"]').hidden).toBe(false);
    expect(after.text('.lecons-parcours')).toBe('Nouvelle');

    // The same when the reader comes back to it from another link.
    mount({ hash });
    visit(RECEIVED);
    const later = mount({ reload: true, markup: updated });
    back();
    expect(later.text('.lecons-parcours')).toBe('Nouvelle');
  });

  it('keeps the message about an unusable link after "Aller au contenu" and a reload', () => {
    mount({ hash: '#n=12' });
    visit('#contenu');
    expect(mount({ reload: true }).find('.lien-perdu').hidden).toBe(false);
  });

  it('says so after a reload when the site no longer has the lessons shown', () => {
    mount({ hash: RECEIVED });
    const without = mount({ reload: true, markup: MARKUP.replaceAll('value="clairance"', 'value="autre"') });
    expect(without.find('.lien-perdu').hidden).toBe(false);
  });

  it('keeps what was composed after an unusable link', () => {
    mount({ hash: '#n=12' }).tick('clairance');
    expect(mount({ reload: true }).chosen()).toEqual(['Clairance']);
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
