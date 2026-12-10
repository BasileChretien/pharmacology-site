// @vitest-environment happy-dom
// The optional account on the review page, with a server kept in memory.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { LINKED_KEY, mountAccount } from '../src/lib/account-dom';
import { SocialError } from '../src/lib/social';
import { newProgress, review, type Progress } from '../src/lib/srs';
import { DemoSyncClient } from '../src/lib/sync-demo';

const now = new Date(2026, 11, 10, 14, 32);
const card = (day: number) => review(newProgress(new Date(2026, 11, day)), 'good', new Date(2026, 11, day));

const SECTION = `<section class="compte">
  <p class="etat-compte"></p>
  <div data-vue="chargement"></div>
  <div data-vue="connexion" hidden>
    <form class="envoi"><input type="email" name="email" /><button type="submit">Recevoir le code</button></form>
    <form class="code" hidden><p class="envoye"></p><input type="text" name="code" />
      <button type="submit">Se connecter</button><button type="button" class="autre-adresse">Changer</button></form>
  </div>
  <div data-vue="connecte" hidden><strong class="adresse"></strong>
    <button type="button" class="synchroniser">Synchroniser</button>
    <button type="button" class="deconnexion">Se déconnecter</button>
    <button type="button" class="supprimer-compte">Supprimer</button>
  </div>
</section>`;

const settle = async (): Promise<void> => {
  for (let i = 0; i < 20; i += 1) await Promise.resolve();
};

async function mount(local: Progress = {}, api = new DemoSyncClient(), answer = true) {
  document.body.innerHTML = SECTION;
  const root = document.querySelector<HTMLElement>('.compte')!;
  let progress = local;
  const write = vi.fn((merged: Progress) => {
    progress = merged;
  });
  const ask = vi.fn((_question: string) => answer);
  const account = mountAccount(root, api, { read: () => progress, write, ask, store: localStorage }, () => now);
  await settle();
  const find = <T extends HTMLElement>(selector: string): T => root.querySelector<T>(selector)!;
  const submit = (form: string): boolean =>
    find(form).dispatchEvent(new Event('submit', { cancelable: true }));
  const signIn = async (code = '123456'): Promise<void> => {
    find<HTMLInputElement>('[name="email"]').value = 'eleve@exemple.fr';
    submit('form.envoi');
    await settle();
    find<HTMLInputElement>('[name="code"]').value = code;
    submit('form.code');
    await settle();
  };
  return {
    api,
    account,
    write,
    ask,
    find,
    submit,
    signIn,
    progress: () => progress,
    shown: () => [...root.querySelectorAll<HTMLElement>('[data-vue]')].filter((b) => !b.hidden).map((b) => b.dataset.vue),
    status: () => find('.etat-compte').textContent ?? '',
  };
}

beforeEach(() => {
  vi.useRealTimers();
  localStorage.clear();
});

describe('signing in', () => {
  it('shows the sign-in form to a reader who is not signed in', async () => {
    expect((await mount()).shown()).toEqual(['connexion']);
  });

  it('refuses an address that is not one, without calling the server', async () => {
    const page = await mount();
    const spy = vi.spyOn(page.api, 'sendLoginCode');
    page.find<HTMLInputElement>('[name="email"]').value = 'eleve';
    page.submit('form.envoi');
    await settle();
    expect(page.status()).toContain('adresse e-mail complète');
    expect(spy).not.toHaveBeenCalled();
  });

  it('signs in with the code, sends the progress of this device and says when', async () => {
    const page = await mount({ 'l/a': card(3) });
    await page.signIn();
    expect(page.shown()).toEqual(['connecte']);
    expect(page.find('.adresse').textContent).toBe('eleve@exemple.fr');
    expect(Object.keys((await page.api.pull())!.cards)).toEqual(['l/a']);
    expect(page.status()).toBe('Progression synchronisée à 14:32.');
  });

  it('says so when the code is wrong, and stays signed out', async () => {
    const page = await mount();
    await page.signIn('000000');
    expect(page.status()).toContain('faux ou a expiré');
    expect(page.shown()).toEqual(['connexion']);
  });
});

describe('progress made outside the account', () => {
  it('is merged into the account only when the reader says yes, and the question names the account', async () => {
    const page = await mount({ 'l/a': card(3) });
    await page.signIn();
    expect(page.ask).toHaveBeenCalledTimes(1);
    expect(page.ask.mock.calls[0]?.[0]).toContain('eleve@exemple.fr');
    expect(localStorage.getItem(LINKED_KEY)).toBe('demo-me');
  });

  it('signs out and sends nothing when the reader says no', async () => {
    const api = new DemoSyncClient();
    await api.push('demo-me', { 'l/b': card(5) }, null);
    const page = await mount({ 'l/a': card(3) }, api, false);
    await page.signIn();
    expect(page.shown()).toEqual(['connexion']);
    expect(await api.currentUser()).toBeNull();
    expect(Object.keys((await api.pull())!.cards)).toEqual(['l/b']);
    expect(Object.keys(page.progress())).toEqual(['l/a']);
    expect(page.status()).toContain("rien n'a été envoyé ni reçu");
  });

  it('is not asked about again on a device already tied to this account', async () => {
    localStorage.setItem(LINKED_KEY, 'demo-me');
    const page = await mount({ 'l/a': card(3) });
    await page.signIn();
    expect(page.ask).not.toHaveBeenCalled();
  });

  it('is asked about even with no card yet, so that nothing is sent later unasked', async () => {
    const page = await mount({}, new DemoSyncClient(), false);
    await page.signIn();
    expect(page.ask).toHaveBeenCalledTimes(1);
    expect(localStorage.getItem(LINKED_KEY)).toBeNull();
  });

  it('is asked about again when another account signs in on the device', async () => {
    localStorage.setItem(LINKED_KEY, 'someone-else');
    const page = await mount({ 'l/a': card(3) });
    await page.signIn();
    expect(page.ask).toHaveBeenCalledTimes(1);
  });
});

describe('syncing', () => {
  it('brings the cards of the account onto this device', async () => {
    const api = new DemoSyncClient();
    await api.push('demo-me', { 'l/b': card(5) }, null);
    const page = await mount({ 'l/a': card(3) }, api);
    await page.signIn();
    expect(Object.keys(page.progress()).sort()).toEqual(['l/a', 'l/b']);
    expect(page.write).toHaveBeenCalledTimes(1);
  });

  it('reads nothing from the server when the page is hidden with nothing waiting', async () => {
    const page = await mount({ 'l/a': card(3) });
    await page.signIn();
    vi.useFakeTimers();
    page.account.changed();
    await vi.advanceTimersByTimeAsync(5000);
    const pull = vi.spyOn(page.api, 'pull');
    Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
    await vi.advanceTimersByTimeAsync(100);
    Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true });
    expect(pull).not.toHaveBeenCalled();
  });

  it('sends an answer a few seconds after it, not at once', async () => {
    const page = await mount({});
    await page.signIn();
    vi.useFakeTimers();
    const push = vi.spyOn(page.api, 'push');
    page.write({ 'l/a': card(6) });
    page.account.changed();
    expect(push).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(5000);
    expect(push).toHaveBeenCalledTimes(1);
  });

  it('keeps the progress on the device and says so when the server does not answer', async () => {
    const page = await mount({ 'l/a': card(3) });
    await page.signIn();
    vi.spyOn(page.api, 'pull').mockRejectedValue(new SocialError('network'));
    page.find('.synchroniser').click();
    await settle();
    expect(page.status()).toContain("n'a pas répondu");
    expect(Object.keys(page.progress())).toEqual(['l/a']);
  });

  it('does nothing for a reader who is not signed in', async () => {
    const page = await mount({ 'l/a': card(3) });
    const pull = vi.spyOn(page.api, 'pull');
    page.account.changed();
    await page.account.syncNow();
    await page.account.erase();
    expect(pull).not.toHaveBeenCalled();
  });
});

describe('leaving', () => {
  it('sends what is waiting, then signs out and keeps the progress here', async () => {
    const page = await mount({});
    await page.signIn();
    page.write({ 'l/a': card(6) });
    page.find('.deconnexion').click();
    await settle();
    expect(page.shown()).toEqual(['connexion']);
    expect(await page.api.currentUser()).toBeNull();
    expect(Object.keys(page.progress())).toEqual(['l/a']);
    expect(page.status()).toContain('déconnecté');
  });

  it('erases the copy of the server on request', async () => {
    const page = await mount({ 'l/a': card(3) });
    await page.signIn();
    await page.account.erase();
    expect(await page.api.pull()).toBeNull();
  });

  it('tells the page when the copy of the server could not be erased', async () => {
    const page = await mount({ 'l/a': card(3) });
    await page.signIn();
    vi.spyOn(page.api, 'erase').mockRejectedValue(new SocialError('network'));
    expect(await page.account.erase()).toBe(false);
  });

  it('deletes the account only after the reader confirms', async () => {
    const page = await mount({ 'l/a': card(3) });
    await page.signIn();
    const remove = vi.spyOn(page.api, 'deleteAccount');
    const ask = vi.fn().mockReturnValue(false);
    window.confirm = ask;
    page.find('.supprimer-compte').click();
    await settle();
    expect(remove).not.toHaveBeenCalled();
    ask.mockReturnValue(true);
    page.find('.supprimer-compte').click();
    await settle();
    expect(remove).toHaveBeenCalledTimes(1);
    expect(page.shown()).toEqual(['connexion']);
    expect(Object.keys(page.progress())).toEqual(['l/a']);
  });
});
