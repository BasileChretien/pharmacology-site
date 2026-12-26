// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mountLessonList } from '../src/lib/lesson-list-dom';
import { buildWordIndex } from '../src/lib/lesson-text';

const PAGE = `
  <form class="recherche" hidden>
    <input name="q" type="search" />
    <select name="theme"><option value="">Tous</option><option value="coeur">C</option><option value="poumon">P</option></select>
    <select name="programme"><option value="">Toutes</option><option value="pharmacie">Ph</option></select>
    <span class="resultat"></span>
    <button type="reset"></button>
  </form>
  <section class="theme" id="coeur"><ul>
    <li data-slug="beta" data-programmes="medecine pharmacie"><a href="/lecons/beta/">Les bêtabloquants</a><p>Freiner</p></li>
    <li data-slug="angor" data-programmes="medecine"><a href="/lecons/angor/">L'angor</a><p>Une artère</p></li>
  </ul></section>
  <section class="theme" id="poumon"><ul>
    <li data-slug="asthme" data-programmes="pharmacie"><a href="/lecons/asthme/">L'asthme</a><p>Inflammation</p></li>
  </ul></section>
  <section class="dans-le-texte" hidden><h2></h2><ul></ul></section>`;

const index = buildWordIndex([
  { slug: 'beta', source: 'bisoprolol bisoprolol' },
  { slug: 'asthme', source: 'bisoprolol, bêtabloquants interdits' },
]);

function mount(address = '/lecons/', loadIndex = vi.fn(async () => index), markup = PAGE) {
  history.replaceState(null, '', address);
  document.body.innerHTML = `<div>${markup}</div>`;
  const root = document.body.firstElementChild as HTMLElement;
  mountLessonList(root, { loadIndex });
  const find = <T extends HTMLElement = HTMLElement>(s: string): T => root.querySelector<T>(s)!;
  return {
    find,
    loadIndex,
    async type(text: string) {
      find<HTMLInputElement>('input').value = text;
      find('input').dispatchEvent(new Event('input'));
      await vi.advanceTimersByTimeAsync(500);
    },
    async pick(name: string, value: string) {
      find<HTMLSelectElement>(`select[name="${name}"]`).value = value;
      find(`select[name="${name}"]`).dispatchEvent(new Event('change'));
      await vi.advanceTimersByTimeAsync(0);
    },
    shown: () =>
      [...root.querySelectorAll<HTMLElement>('li[data-slug]')].filter((li) => !li.hidden).map((li) => li.dataset.slug),
    inText: () => [...root.querySelectorAll('.dans-le-texte a')].map((a) => a.getAttribute('href')),
    said: () => find('.resultat').textContent,
  };
}

const listen = vi.spyOn(window, 'addEventListener');

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  // A page mounted by an earlier test must not write the address of the next one.
  for (const [type, listener] of listen.mock.calls) window.removeEventListener(type, listener as EventListener);
  listen.mockClear();
  vi.useRealTimers();
});

describe('the lessons page', () => {
  it('shows the search and every lesson, and downloads nothing yet', () => {
    const page = mount();
    expect(page.find('form').hidden).toBe(false);
    expect(page.shown()).toEqual(['beta', 'angor', 'asthme']);
    expect(page.loadIndex).not.toHaveBeenCalled();
  });

  it('finds a lesson by its title, then those that speak of it', async () => {
    const page = mount();
    await page.type('betabloquant');
    expect(page.shown()).toEqual(['beta']);
    expect(page.find('#poumon').hidden).toBe(true);
    expect(page.inText()).toEqual(['/lecons/asthme/']);
    expect(page.said()).toBe('1 leçon sur ce sujet, et 1 autre qui en parle.');
  });

  it('finds a medicine named only in the text', async () => {
    const page = mount();
    await page.type('Bisoprolol');
    expect(page.shown()).toEqual([]);
    expect(page.inText()).toEqual(['/lecons/beta/', '/lecons/asthme/']);
    expect(page.said()).toBe('2 leçons en parlent.');
    expect(page.find('.dans-le-texte h2').textContent).toBe('Les leçons qui en parlent');
    expect(page.loadIndex).toHaveBeenCalledTimes(1);
  });

  it('says that it shows only the lessons that speak of it most', async () => {
    const slugs = Array.from({ length: 14 }, (_, i) => `l${i}`);
    const items = slugs
      .map((slug) => `<li data-slug="${slug}"><a href="/lecons/${slug}/">Titre</a><p>Résumé</p></li>`)
      .join('');
    const fever = buildWordIndex(slugs.map((slug) => ({ slug, source: 'fièvre' })));
    const page = mount(
      '/lecons/',
      vi.fn(async () => fever),
      PAGE.replace('id="poumon"><ul>', `id="poumon"><ul>${items}`),
    );
    await page.type('fièvre');
    expect(page.inText()).toHaveLength(12);
    expect(page.said()).toBe('14 leçons en parlent. Voici les 12 qui en parlent le plus.');
  });

  it('finds a word written with a hyphen, in the titles and in the texts', async () => {
    const page = mount();
    await page.type('bêta-bloquants');
    expect(page.shown()).toEqual(['beta']);
    expect(page.inText()).toEqual(['/lecons/asthme/']);
  });

  it('applies the filters to both lists', async () => {
    const page = mount();
    await page.pick('programme', 'pharmacie');
    expect(page.shown()).toEqual(['beta', 'asthme']);
    await page.pick('theme', 'poumon');
    expect(page.shown()).toEqual(['asthme']);
    expect(page.said()).toBe('1 leçon.');
    await page.type('bisoprolol');
    expect(page.inText()).toEqual(['/lecons/asthme/']);
  });

  it('keeps the search in the address and reads it back', async () => {
    const page = mount();
    await page.type('asthme');
    await page.pick('theme', 'poumon');
    expect(location.hash).toBe('#q=asthme&theme=poumon');
    // The part of the address that is sent to the server says nothing of the search.
    expect(location.search).toBe('');
    const again = mount(`/lecons/${location.hash}`);
    expect(again.shown()).toEqual(['asthme']);
    const odd = mount('/lecons/#theme=inconnu');
    expect(odd.shown()).toHaveLength(3);
  });

  it('shows everything again after a reset', async () => {
    const page = mount('/lecons/#q=asthme');
    page.find<HTMLFormElement>('form').reset();
    page.find<HTMLInputElement>('input').value = '';
    await vi.advanceTimersByTimeAsync(10);
    expect(page.shown()).toHaveLength(3);
    expect(location.hash).toBe('');
  });

  it('follows an address opened while the page is shown', () => {
    const page = mount('/lecons/#q=asthme');
    history.replaceState(null, '', '/lecons/#theme=coeur');
    window.dispatchEvent(new Event('hashchange'));
    expect(page.shown()).toEqual(['beta', 'angor']);
    expect(page.find<HTMLInputElement>('input').value).toBe('');
  });

  it('keeps the search when a link inside the page is followed', () => {
    const page = mount('/lecons/#q=asthme');
    history.replaceState(null, '', '/lecons/#contenu');
    window.dispatchEvent(new Event('hashchange'));
    expect(page.find<HTMLInputElement>('input').value).toBe('asthme');
    expect(page.shown()).toEqual(['asthme']);
    // Back from a lesson still finds the search.
    expect(location.hash).toBe('#q=asthme');
  });

  it('says that it is searching until the texts are there', async () => {
    let arrive: (loaded: typeof index) => void = () => {};
    const page = mount(
      '/lecons/',
      vi.fn(() => new Promise<typeof index>((resolve) => (arrive = resolve))),
    );
    await page.type('bisoprolol');
    expect(page.said()).toBe('Recherche en cours…');
    arrive(index);
    await vi.advanceTimersByTimeAsync(0);
    expect(page.said()).toBe('2 leçons en parlent.');
  });

  it('says that it is searching again after a failed download', async () => {
    const page = mount(
      '/lecons/',
      vi
        .fn()
        .mockRejectedValueOnce(new Error('offline'))
        .mockReturnValue(new Promise<typeof index>(() => {})),
    );
    await page.type('asthme');
    await page.type('bisoprolol');
    expect(page.said()).toBe('Recherche en cours…');
  });

  it('shows every lesson when the address names a theme of the page', () => {
    expect(mount('/lecons/#poumon').shown()).toHaveLength(3);
  });

  it('says so when the texts cannot be read, and asks again at the next search', async () => {
    const page = mount('/lecons/', vi.fn().mockRejectedValueOnce(new Error('offline')).mockResolvedValue(index));
    await page.type('asthme');
    expect(page.shown()).toEqual(['asthme']);
    expect(page.said()).toContain('seuls les titres');
    await page.type('bisoprolol');
    expect(page.said()).not.toContain('seuls les titres');
    expect(page.inText()).toHaveLength(2);
  });
});
