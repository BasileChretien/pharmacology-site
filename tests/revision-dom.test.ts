// @vitest-environment happy-dom
// The review page as a whole: what a sync may and may not do to the reader's place on it.
import { beforeEach, expect, it, vi } from 'vitest';
import { LINKED_KEY } from '../src/lib/account-dom';
import type { DeckCard } from '../src/lib/queue';
import { mountRevision } from '../src/lib/revision-dom';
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

  // Seen on another device a month ago: due now, so it comes before the new card.
  const month = new Date(Date.now() - 30 * 24 * 3600 * 1000);
  answer({ version: 1, cards: { 'l/b': await review(newProgress(month), 'good', month) } });
  await vi.waitFor(() => expect(find('.recto').textContent).toBe('Question b'));
  expect(focus).not.toHaveBeenCalled();
});
