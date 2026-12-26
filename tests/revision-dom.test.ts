// @vitest-environment happy-dom
// The review page as a whole: what a sync may and may not do to the reader's place on it.
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { LINKED_KEY } from '../src/lib/account-dom';
import { PROGRESS_EVENT } from '../src/lib/due-notice-dom';
import type { DeckCard } from '../src/lib/queue';
import { holdInPlace, mountRevision } from '../src/lib/revision-dom';
import { newProgress, review } from '../src/lib/srs';
import type { RemoteProgress } from '../src/lib/sync';
import { DemoSyncClient } from '../src/lib/sync-demo';

let client: DemoSyncClient;
vi.mock('../src/lib/sync-supabase', () => ({ connectSync: () => client }));

const card = (name: string): DeckCard => ({
  id: `l/${name}`,
  lesson: 'l',
  lessonTitle: 'Leçon',
  tier: 1,
  tracks: ['medecine'],
  front: `Question ${name}`,
  back: 'Réponse',
  sources: [],
});

const PAGE = `<div id="revision" data-base="/">
  <script type="application/json" id="deck">${JSON.stringify([card('a'), card('b')])}</script>
  <div class="carte"><p class="recto"></p><button type="button" class="voir">Voir la réponse</button>
    <div class="reponse" hidden><button type="button" data-rating="good">Bien</button></div></div>
  <div class="vide" hidden><p></p></div>
  <section class="compte" data-url="https://example.test" data-key="k" hidden>
    <p class="etat-compte"></p>
    <details><summary>Compte</summary>
      <div data-vue="connexion" hidden></div>
      <div data-vue="connecte" hidden><strong class="adresse"></strong></div>
    </details>
  </section>
</div>`;

beforeEach(async () => {
  localStorage.clear();
  client = new DemoSyncClient();
  await client.confirmLoginCode('eleve@exemple.fr', '123456');
});

afterEach(() => vi.restoreAllMocks());

it('stays on the account when the first sync, slower than the sign-in, brings another card', async () => {
  localStorage.setItem(LINKED_KEY, 'demo-me');
  location.hash = '#access_token=a&token_type=bearer';
  let answer = (_remote: RemoteProgress): void => {};
  vi.spyOn(client, 'pull').mockReturnValueOnce(new Promise((resolve) => (answer = resolve)));
  document.body.innerHTML = PAGE;
  const find = (selector: string): HTMLElement => document.querySelector<HTMLElement>(selector)!;
  const scroll = vi.spyOn(find('.compte'), 'scrollIntoView').mockImplementation(() => {});
  const focus = vi.spyOn(find('.voir'), 'focus');

  mountRevision(find('#revision'));
  expect(find('.recto').textContent).toBe('Question a');
  await vi.waitFor(() => expect(scroll).toHaveBeenCalledTimes(1));
  expect(find('details').hasAttribute('open')).toBe(true);
  focus.mockClear();

  // The reader is on the account, the card is above. The new card is 80 pixels taller, and the
  // count that appears in the menu makes the header 40 pixels taller.
  let header = 0;
  document.addEventListener(PROGRESS_EVENT, () => (header = 40), { once: true });
  const rect = (selector: string, top: () => number): void => {
    vi.spyOn(find(selector), 'getBoundingClientRect').mockImplementation(() => new DOMRect(0, top(), 300, 200));
  };
  rect('.carte', () => -400);
  // It is the last section: on a tall screen it stays in the lower half.
  rect('.compte', () => window.innerHeight - 200 + header + (find('.recto').textContent === 'Question b' ? 80 : 0));
  const scrollBy = vi.spyOn(window, 'scrollBy').mockImplementation(() => {});

  // Seen on another device a month ago: due now, so it comes before the new card.
  const month = new Date(Date.now() - 30 * 24 * 3600 * 1000);
  answer({ version: 1, cards: { 'l/b': review(newProgress(month), 'good', month) } });
  await vi.waitFor(() => expect(find('.recto').textContent).toBe('Question b'));
  expect(focus).not.toHaveBeenCalled();
  expect(scrollBy).toHaveBeenCalledExactlyOnceWith({ top: 120, behavior: 'instant' });
});

it.each([
  ['the reader still sees the top of the card', 100, 300],
  ['the account is below the screen', -100, 5000],
  ['only the top of the account shows at the bottom', -5, window.innerHeight - 10],
  ['the account is above the screen', -900, -300],
])('does not scroll when %s', (_case, cardTop, boxTop) => {
  const box = document.createElement('div');
  const above = document.createElement('div');
  let grown = 0;
  vi.spyOn(above, 'getBoundingClientRect').mockImplementation(() => new DOMRect(0, cardTop, 300, 200));
  vi.spyOn(box, 'getBoundingClientRect').mockImplementation(() => new DOMRect(0, boxTop + grown, 300, 200));
  const scrollBy = vi.spyOn(window, 'scrollBy').mockImplementation(() => {});
  holdInPlace(box, above, () => (grown = 80));
  expect(grown).toBe(80);
  expect(scrollBy).not.toHaveBeenCalled();
});

it.each([
  ['in', ['summary'], 1],
  ['in, then outside,', ['summary', '.voir'], 0],
])('after a click %s the account low on the screen, scrolls accordingly', async (_where, targets, times) => {
  localStorage.setItem(LINKED_KEY, 'demo-me');
  location.hash = '';
  let answer = (_remote: RemoteProgress): void => {};
  const pull = vi.spyOn(client, 'pull').mockReturnValueOnce(new Promise((resolve) => (answer = resolve)));
  document.body.innerHTML = PAGE;
  const find = (selector: string): HTMLElement => document.querySelector<HTMLElement>(selector)!;
  mountRevision(find('#revision'));
  // Before the account's code is loaded.
  for (const target of targets) find(target).click();
  await vi.waitFor(() => expect(pull).toHaveBeenCalled());

  let header = 0;
  document.addEventListener(PROGRESS_EVENT, () => (header = 40), { once: true });
  vi.spyOn(find('.carte'), 'getBoundingClientRect').mockImplementation(() => new DOMRect(0, -400, 300, 200));
  vi.spyOn(find('.compte'), 'getBoundingClientRect').mockImplementation(
    () => new DOMRect(0, window.innerHeight - 200 + header, 300, 200),
  );
  const scrollBy = vi.spyOn(window, 'scrollBy').mockImplementation(() => {});
  const month = new Date(Date.now() - 30 * 24 * 3600 * 1000);
  answer({ version: 1, cards: { 'l/b': review(newProgress(month), 'good', month) } });
  await vi.waitFor(() => expect(header).toBe(40));
  expect(scrollBy).toHaveBeenCalledTimes(times);
});

it('says that it is erasing while the server has not answered', async () => {
  localStorage.setItem(LINKED_KEY, 'demo-me');
  location.hash = '';
  document.body.innerHTML = PAGE.replace(
    '<div class="vide"',
    '<p class="etat"></p><button type="button" class="effacer">Tout effacer</button><div class="vide"',
  );
  const find = (selector: string): HTMLElement => document.querySelector<HTMLElement>(selector)!;
  vi.stubGlobal('confirm', () => true);
  let fail = (_error: Error): void => {};
  const erase = vi.spyOn(client, 'erase').mockReturnValueOnce(new Promise((_, reject) => (fail = reject)));
  mountRevision(find('#revision'));
  await vi.waitFor(() => expect(find('.etat-compte').textContent).toContain('synchronisée'));
  find('.effacer').click();
  expect(find('.etat').textContent).toBe('Effacement en cours…');
  await vi.waitFor(() => expect(erase).toHaveBeenCalled());
  fail(new Error('offline'));
  await vi.waitFor(() => expect(find('.etat').textContent).toContain('vos cartes restent sur cet appareil'));
  vi.unstubAllGlobals();
});
