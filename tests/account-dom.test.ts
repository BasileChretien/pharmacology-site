// @vitest-environment happy-dom
// The optional account on the review page, with a server kept in memory.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CHECK_LIMIT_MS } from '../src/lib/check-code-dom';
import { forgetLastAccount, LAST_KEY, LINKED_KEY, mountAccount } from '../src/lib/account-dom';
import { SocialError } from '../src/lib/social';
import { newProgress, review, type Progress } from '../src/lib/srs';
import { DemoSyncClient } from '../src/lib/sync-demo';

const now = new Date(2026, 11, 10, 14, 32);
const card = (day: number) => review(newProgress(new Date(2026, 11, day)), 'good', new Date(2026, 11, day));

const SECTION = `<section class="compte">
  <p class="etat-compte"></p>
  <div data-vue="chargement"></div>
  <div data-vue="connexion" hidden>
    <form class="envoi"><input type="email" name="email" /><p class="suivi-envoi"></p><button type="submit">Recevoir un code</button>
      <button type="button" class="deja-code">J'ai déjà un code</button></form>
    <form class="code" hidden><p class="envoye" tabindex="-1"></p><input type="text" name="code" /><p class="suivi-code"></p><p class="erreur-code"></p>
      <button type="submit">Se connecter</button><button type="button" class="autre-adresse">Changer</button></form>
  </div>
  <div data-vue="connecte" hidden><strong class="adresse"></strong>
    <div class="lier" hidden><button type="button" class="activer">Synchroniser cet appareil</button></div>
    <div class="actif" hidden>
      <button type="button" class="synchroniser">Synchroniser</button>
      <button type="button" class="arreter">Ne plus synchroniser</button>
    </div>
    <button type="button" class="deconnexion">Se déconnecter</button>
    <button type="button" class="supprimer-compte">Supprimer</button>
  </div>
</section>`;

const settle = async (): Promise<void> => {
  for (let i = 0; i < 30; i += 1) await Promise.resolve();
};

/** A server on which the student is already signed in, as after a visit to the duels. */
async function signedIn(): Promise<DemoSyncClient> {
  const api = new DemoSyncClient();
  await api.confirmLoginCode('eleve@exemple.fr', '123456');
  return api;
}

/** The ids of the cards the server keeps for the account. */
const kept = async (api: DemoSyncClient): Promise<string[]> => Object.keys((await api.pull())?.cards ?? {}).sort();

async function mount(local: Progress = {}, api = new DemoSyncClient()) {
  document.body.innerHTML = SECTION;
  const root = document.querySelector<HTMLElement>('.compte')!;
  let progress = local;
  const write = vi.fn((merged: Progress) => {
    progress = merged;
  });
  const ask = vi.fn((_question: string) => true);
  const account = mountAccount(root, api, { read: () => progress, write, ask, store: localStorage }, () => now);
  await settle();
  const find = <T extends HTMLElement>(selector: string): T => root.querySelector<T>(selector)!;
  const submit = (form: string): boolean =>
    find(form).dispatchEvent(new Event('submit', { cancelable: true }));
  const signIn = async (code = '123456', email = 'eleve@exemple.fr'): Promise<void> => {
    find<HTMLInputElement>('[name="email"]').value = email;
    submit('form.envoi');
    await settle();
    find<HTMLInputElement>('[name="code"]').value = code;
    submit('form.code');
    await settle();
  };
  const click = async (selector: string): Promise<void> => {
    find(selector).click();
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
    click,
    progress: () => progress,
    shown: () => [...root.querySelectorAll<HTMLElement>('[data-vue]')].filter((b) => !b.hidden).map((b) => b.dataset.vue),
    syncing: () => !find('.actif').hidden && find('.lier').hidden,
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
    expect(page.find('.suivi-envoi').textContent).toContain('adresse e-mail complète');
    expect(document.activeElement).toBe(page.find('[name="email"]'));
    expect(spy).not.toHaveBeenCalled();
  });

  it('signs in with the code, ties the device, sends its progress once and says when', async () => {
    const page = await mount({ 'l/a': card(3) });
    const pull = vi.spyOn(page.api, 'pull');
    await page.signIn();
    expect(page.shown()).toEqual(['connecte']);
    expect(page.syncing()).toBe(true);
    expect(page.find('.adresse').textContent).toBe('eleve@exemple.fr');
    expect(localStorage.getItem(LINKED_KEY)).toBe('demo-me');
    expect(pull).toHaveBeenCalledTimes(1);
    expect(Object.keys((await page.api.pull())!.cards)).toEqual(['l/a']);
    expect(page.status()).toBe('Progression synchronisée à 14:32.');
    expect(page.ask).not.toHaveBeenCalled();
  });

  it('tells the reader to type the code of the message, and starts with an empty field', async () => {
    const page = await mount();
    page.find<HTMLInputElement>('[name="email"]').value = ' eleve@exemple.fr ';
    page.find<HTMLInputElement>('[name="code"]').value = '111111';
    page.submit('form.envoi');
    await settle();
    const sent = page.find('.envoye');
    expect(sent.textContent).toContain('envoyé à eleve@exemple.fr.');
    expect(sent.textContent).toContain('Saisissez ici le code');
    expect(sent.textContent).not.toContain('lien');
    expect(page.find<HTMLInputElement>('[name="code"]').value).toBe('');
    expect(document.activeElement).toBe(sent);
  });

  it('takes a code received before the page was reloaded, without sending another', async () => {
    const page = await mount();
    const send = vi.spyOn(page.api, 'sendLoginCode');
    await page.click('.deja-code');
    expect(page.find('.suivi-envoi').textContent).toContain('adresse e-mail complète');
    expect(document.activeElement).toBe(page.find('[name="email"]'));
    expect(page.find('form.code').hidden).toBe(true);
    page.find<HTMLInputElement>('[name="email"]').value = 'eleve@exemple.fr';
    await page.click('.deja-code');
    expect(page.find('.suivi-envoi').textContent).toBe('');
    expect(page.find('form.code').hidden).toBe(false);
    page.find<HTMLInputElement>('[name="code"]').value = '123456';
    page.submit('form.code');
    await settle();
    expect(send).not.toHaveBeenCalled();
    expect(page.shown()).toEqual(['connecte']);
  });

  it('forgets the last refusal as soon as another code is sent to the server', async () => {
    const page = await mount();
    await page.signIn('000000');
    vi.spyOn(page.api, 'confirmLoginCode').mockReturnValue(new Promise(() => {}));
    page.submit('form.code');
    await settle();
    expect(page.find('.erreur-code').textContent).toBe('');
  });

  it('ties the device when the code is accepted after the form gave up, but not to a student of another tab', async () => {
    vi.useFakeTimers();
    const page = await mount({ 'l/a': card(3) });
    const signIn = page.api.confirmLoginCode.bind(page.api);
    let accept = (): void => {};
    vi.spyOn(page.api, 'confirmLoginCode').mockImplementationOnce(async (email, code) => {
      await new Promise<void>((resolve) => (accept = resolve));
      await signIn(email, code);
    });
    await page.signIn();
    await vi.advanceTimersByTimeAsync(CHECK_LIMIT_MS);
    await settle();
    expect(page.find('.erreur-code').textContent).toContain("n'a pas répondu à temps");

    // Another tab signs in: this page did not ask for it.
    await signIn('autre@exemple.fr', '123456');
    await settle();
    expect(page.shown()).toEqual(['connecte']);
    expect(page.syncing()).toBe(false);

    accept();
    await settle();
    expect(page.syncing()).toBe(true);
    expect(page.find('.erreur-code').textContent).toBe('');
    expect(page.find('form.code').hidden).toBe(true);
  });

  it('says that the code is wrong when the old one is sent again after signing out', async () => {
    const page = await mount();
    await page.signIn();
    await page.click('.deconnexion');
    vi.spyOn(page.api, 'confirmLoginCode').mockRejectedValue(new SocialError('bad_login_code'));
    await page.signIn();
    expect(page.find('.erreur-code').textContent).toContain('faux ou a expiré');
    expect(page.find('form.code').hidden).toBe(false);
  });

  it('asks for the code without calling the server when the field holds none', async () => {
    const page = await mount();
    const confirm = vi.spyOn(page.api, 'confirmLoginCode');
    for (const typed of ['', '12', 'ABC123', '123-456', '123456123456']) {
      await page.signIn(typed);
      expect(page.find('.erreur-code').textContent).toContain('uniquement des chiffres, entre six et dix');
      expect(document.activeElement).toBe(page.find('[name="code"]'));
    }
    expect(confirm).not.toHaveBeenCalled();
  });

  it('explains a sign-in link that did not work, unless the reader is signed in anyway', async () => {
    for (const [api, says] of [
      [new DemoSyncClient(), true],
      [await signedIn(), false],
    ] as const) {
      document.body.innerHTML = SECTION;
      const root = document.querySelector<HTMLElement>('.compte')!;
      const hooks = { read: () => ({}), write: vi.fn(), ask: () => true, store: localStorage, linkProblem: 'Lien expiré.' };
      await mountAccount(root, api, hooks, () => now).ready;
      expect(root.querySelector('.etat-compte')!.textContent === 'Lien expiré.').toBe(says);
    }
  });

  it('is ready once the reader is known, without waiting for a slow first sync', async () => {
    const api = await signedIn();
    localStorage.setItem(LINKED_KEY, 'demo-me');
    vi.spyOn(api, 'pull').mockReturnValue(new Promise(() => {}));
    const page = await mount({ 'l/a': card(3) }, api);
    let ready = false;
    void page.account.ready.then(() => (ready = true));
    await settle();
    expect(page.find('.adresse').textContent).toBe('eleve@exemple.fr');
    expect(api.pull).toHaveBeenCalled();
    expect(ready).toBe(true);
  });

  it('says so when the code is wrong, and stays signed out', async () => {
    const page = await mount();
    await page.signIn('000000');
    // Beside the field: on a phone, the status line above the form is out of sight.
    expect(page.find('.erreur-code').textContent).toContain('faux ou a expiré');
    expect(page.shown()).toEqual(['connexion']);
    expect(localStorage.getItem(LINKED_KEY)).toBeNull();
  });
});

describe('a session the reader did not open here', () => {
  it('sends and receives nothing until the reader switches syncing on, and stays open', async () => {
    const api = await signedIn();
    await api.push('demo-me', { 'l/b': card(5) }, null);
    const pull = vi.spyOn(api, 'pull');
    const push = vi.spyOn(api, 'push');
    const page = await mount({ 'l/a': card(3) }, api);
    page.account.changed();
    await page.account.syncNow();
    expect(page.shown()).toEqual(['connecte']);
    expect(page.syncing()).toBe(false);
    expect(pull).not.toHaveBeenCalled();
    expect(push).not.toHaveBeenCalled();
    expect(await api.currentUser()).not.toBeNull();
    expect(Object.keys(page.progress())).toEqual(['l/a']);
  });

  it('merges both sides once the reader switches syncing on', async () => {
    const api = await signedIn();
    await api.push('demo-me', { 'l/b': card(5) }, null);
    const page = await mount({ 'l/a': card(3) }, api);
    await page.click('.activer');
    expect(page.syncing()).toBe(true);
    expect(page.ask).not.toHaveBeenCalled();
    expect(Object.keys(page.progress()).sort()).toEqual(['l/a', 'l/b']);
    expect(Object.keys((await api.pull())!.cards).sort()).toEqual(['l/a', 'l/b']);
  });

  it('does not tie a device another account used, even on a sign-in typed here', async () => {
    localStorage.setItem(LINKED_KEY, 'someone-else');
    const page = await mount({ 'l/a': card(3) });
    await page.signIn();
    expect(page.syncing()).toBe(false);
    expect(await page.api.pull()).toBeNull();
  });

  it('asks before merging the cards of a device another account used', async () => {
    localStorage.setItem(LINKED_KEY, 'someone-else');
    const page = await mount({ 'l/a': card(3) }, await signedIn());
    page.ask.mockReturnValue(false);
    await page.click('.activer');
    expect(page.ask).toHaveBeenCalledTimes(1);
    expect(page.syncing()).toBe(false);
    expect(await page.api.pull()).toBeNull();
    page.ask.mockReturnValue(true);
    await page.click('.activer');
    expect(page.syncing()).toBe(true);
    expect(Object.keys((await page.api.pull())!.cards)).toEqual(['l/a']);
  });
});

describe('a shared device', () => {
  it('asks the next account even after the first one stopped syncing and signed out', async () => {
    const page = await mount({ 'l/a': card(3) });
    await page.signIn();
    await page.click('.arreter');
    await page.click('.deconnexion');
    expect(localStorage.getItem(LAST_KEY)).toBe('demo-me');
    localStorage.setItem(LAST_KEY, 'someone-else');
    await page.api.erase();
    await page.signIn();
    expect(page.syncing()).toBe(false);
    expect(await kept(page.api)).toEqual([]);
    page.ask.mockReturnValue(false);
    await page.click('.activer');
    expect(page.ask).toHaveBeenCalledTimes(1);
    expect(await kept(page.api)).toEqual([]);
  });

  it('keeps the mark of the last account when that account is deleted', async () => {
    const page = await mount({ 'l/a': card(3) });
    await page.signIn();
    await page.click('.supprimer-compte');
    expect(localStorage.getItem(LINKED_KEY)).toBeNull();
    expect(localStorage.getItem(LAST_KEY)).toBe('demo-me');
  });

  it('ties at once a device that holds no card, whoever synced it before', async () => {
    localStorage.setItem(LAST_KEY, 'someone-else');
    const page = await mount({});
    await page.signIn();
    expect(page.syncing()).toBe(true);
    expect(page.ask).not.toHaveBeenCalled();
  });

  it('forgets the last account once the device is erased, unless it still syncs', async () => {
    localStorage.setItem(LAST_KEY, 'someone-else');
    forgetLastAccount(localStorage);
    expect(localStorage.getItem(LAST_KEY)).toBeNull();
    localStorage.setItem(LAST_KEY, 'demo-me');
    localStorage.setItem(LINKED_KEY, 'demo-me');
    forgetLastAccount(localStorage);
    expect(localStorage.getItem(LAST_KEY)).toBe('demo-me');
  });

  it('gives the mark to a device tied before the mark existed', async () => {
    localStorage.setItem(LINKED_KEY, 'demo-me');
    const page = await mount({ 'l/a': card(3) }, await signedIn());
    await page.click('.arreter');
    expect(localStorage.getItem(LAST_KEY)).toBe('demo-me');
  });

  it('leaves the device untied when the storage takes only one of the two marks', async () => {
    document.body.innerHTML = SECTION;
    const root = document.querySelector<HTMLElement>('.compte')!;
    const kept = new Map<string, string>();
    const store = {
      getItem: (key: string) => kept.get(key) ?? null,
      setItem: (key: string, value: string) => {
        if (key === LAST_KEY) throw new Error('full');
        kept.set(key, value);
      },
      removeItem: (key: string) => void kept.delete(key),
    };
    const hooks = { read: () => ({ 'l/a': card(3) }), write: () => {}, ask: () => true, store };
    mountAccount(root, await signedIn(), hooks);
    await settle();
    root.querySelector<HTMLElement>('.activer')!.click();
    await settle();
    expect(kept.get(LINKED_KEY)).toBeUndefined();
    expect(root.querySelector('.etat-compte')!.textContent).toContain('stockage');
  });

  it('writes nothing here and sends nothing from a sync that ends after syncing was stopped', async () => {
    const api = new DemoSyncClient();
    await api.push('demo-me', { 'l/b': card(5) }, null);
    const page = await mount({ 'l/a': card(3) }, api);
    const push = vi.spyOn(api, 'push');
    localStorage.setItem(LAST_KEY, 'someone-else');
    await page.signIn();
    let release = (): void => {};
    const pull = api.pull.bind(api);
    vi.spyOn(api, 'pull').mockImplementation(async () => {
      await new Promise<void>((done) => (release = done));
      return pull();
    });
    await page.click('.activer');
    await page.click('.arreter');
    release();
    await settle();
    expect(page.write).not.toHaveBeenCalled();
    expect(push).not.toHaveBeenCalled();
  });

  it('says so when the storage is blocked and syncing cannot be switched on', async () => {
    document.body.innerHTML = SECTION;
    const root = document.querySelector<HTMLElement>('.compte')!;
    const store = {
      getItem: () => null,
      setItem: () => {
        throw new Error('blocked');
      },
      removeItem: () => {},
    };
    mountAccount(root, await signedIn(), { read: () => ({}), write: () => {}, ask: () => true, store });
    await settle();
    root.querySelector<HTMLElement>('.activer')!.click();
    await settle();
    expect(root.querySelector('.etat-compte')!.textContent).toContain('stockage');
    expect(root.querySelector<HTMLElement>('.actif')!.hidden).toBe(true);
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
    await page.click('.synchroniser');
    expect(page.status()).toContain('sera envoyée à la prochaine synchronisation');
    expect(Object.keys(page.progress())).toEqual(['l/a']);
  });

  it('says that a progress too large for the account stays on the device', async () => {
    const page = await mount({});
    await page.signIn();
    vi.spyOn(page.api, 'push').mockRejectedValue(new SocialError('progress_too_large'));
    page.write({ 'l/a': card(6) });
    await page.account.syncNow();
    expect(page.status()).toContain('trop volumineuse');
  });

  it('stops on request, keeping the session, the device and the account as they are', async () => {
    const page = await mount({ 'l/a': card(3) });
    await page.signIn();
    await page.click('.arreter');
    const push = vi.spyOn(page.api, 'push');
    page.write({ 'l/a': card(3), 'l/c': card(7) });
    page.account.changed();
    await page.account.syncNow();
    expect(page.syncing()).toBe(false);
    expect(localStorage.getItem(LINKED_KEY)).toBeNull();
    expect(push).not.toHaveBeenCalled();
    expect(await page.api.currentUser()).not.toBeNull();
    expect(Object.keys((await page.api.pull())!.cards)).toEqual(['l/a']);
  });

  it('does nothing for a reader who is not signed in', async () => {
    const page = await mount({ 'l/a': card(3) });
    const pull = vi.spyOn(page.api, 'pull');
    page.account.changed();
    await page.account.syncNow();
    expect(await page.account.erase()).toBe(true);
    expect(pull).not.toHaveBeenCalled();
  });
});

describe('erasing', () => {
  it('erases the copy of the server on request', async () => {
    const page = await mount({ 'l/a': card(3) });
    await page.signIn();
    expect(await page.account.erase()).toBe(true);
    expect(await kept(page.api)).toEqual([]);
  });

  it('tells the page when the copy of the server could not be erased', async () => {
    const page = await mount({ 'l/a': card(3) });
    await page.signIn();
    vi.spyOn(page.api, 'erase').mockRejectedValue(new SocialError('network'));
    expect(await page.account.erase()).toBe(false);
  });

  it('leaves the account alone on a device that does not sync with it', async () => {
    const api = await signedIn();
    await api.push('demo-me', { 'l/b': card(5) }, null);
    const page = await mount({ 'l/a': card(3) }, api);
    expect(await page.account.erase()).toBe(true);
    expect(Object.keys((await api.pull())!.cards)).toEqual(['l/b']);
  });

  it('gives up when the server never answers the erasure, sends again, and can be asked again', async () => {
    const page = await mount({ 'l/a': card(3) });
    await page.signIn();
    vi.useFakeTimers();
    vi.spyOn(page.api, 'erase').mockReturnValueOnce(new Promise(() => {}));
    const refused = page.account.erase();
    await vi.advanceTimersByTimeAsync(10_000);
    expect(await Promise.race([refused, settle().then(() => 'still waiting')])).toBe(false);
    page.write({ 'l/a': card(3), 'l/c': card(7) });
    await vi.advanceTimersByTimeAsync(4000);
    expect(Object.keys((await page.api.pull())!.cards).sort()).toEqual(['l/a', 'l/c']);
    expect(await page.account.erase()).toBe(true);
    expect(await kept(page.api)).toEqual([]);
  });

  it('does not wait for the sync under way, which brings nothing back when it goes on', async () => {
    const page = await mount({ 'l/a': card(3) });
    await page.signIn();
    let answer = (_none: null): void => {};
    const pull = vi.spyOn(page.api, 'pull').mockReturnValueOnce(new Promise((resolve) => (answer = resolve)));
    void page.account.syncNow();
    expect(await page.account.erase()).toBe(true);
    page.write({});
    answer(null);
    await settle();
    expect(pull).toHaveBeenCalledTimes(1);
    expect(page.progress()).toEqual({});
    expect(await kept(page.api)).toEqual([]);
  });

  it('sends the progress again when the erasure reaches the server after the page gave up', async () => {
    const page = await mount({ 'l/a': card(3) });
    await page.signIn();
    vi.useFakeTimers();
    const erase = page.api.erase.bind(page.api);
    let arrive = (): void => {};
    vi.spyOn(page.api, 'erase').mockImplementationOnce(async () => {
      await new Promise<void>((resolve) => (arrive = resolve));
      await erase();
    });
    const refused = page.account.erase();
    await vi.advanceTimersByTimeAsync(14_000);
    expect(await refused).toBe(false);
    expect(await kept(page.api)).toEqual(['l/a']);
    arrive();
    await settle();
    expect(await kept(page.api)).toEqual([]);
    await vi.advanceTimersByTimeAsync(4000);
    expect(await kept(page.api)).toEqual(['l/a']);
  });

  it('says what stopping does, not what the account holds, after an erasure without an answer', async () => {
    const page = await mount({ 'l/a': card(3) });
    await page.signIn();
    vi.spyOn(page.api, 'erase').mockRejectedValueOnce(new SocialError('network'));
    expect(await page.account.erase()).toBe(false);
    await page.click('.arreter');
    expect(page.status()).toContain("Cet arrêt n'efface rien");
    expect(page.status()).not.toContain('conservée');
  });

  it.each(['before', 'during'])('sends the answers given %s an erasure that failed', async (when) => {
    const page = await mount({ 'l/a': card(3) });
    await page.signIn();
    vi.useFakeTimers();
    vi.spyOn(page.api, 'erase').mockReturnValueOnce(new Promise(() => {}));
    const answer = (): void => {
      page.write({ ...page.progress(), 'l/c': card(7) });
      page.account.changed();
    };
    if (when === 'before') answer();
    const refused = page.account.erase();
    if (when === 'during') answer();
    await vi.advanceTimersByTimeAsync(10_000);
    expect(await refused).toBe(false);
    await vi.advanceTimersByTimeAsync(4000);
    expect(await kept(page.api)).toEqual(['l/a', 'l/c']);
  });

  it('treats a second request as the first one while it runs', async () => {
    const page = await mount({ 'l/a': card(3) });
    await page.signIn();
    const erase = vi.spyOn(page.api, 'erase');
    const both = [page.account.erase(), page.account.erase()];
    expect(await Promise.all(both)).toEqual([true, true]);
    expect(erase).toHaveBeenCalledTimes(1);
  });

  it('sends what a sync had to send when the erasure that held it back fails', async () => {
    const page = await mount({ 'l/a': card(3) });
    await page.signIn();
    vi.useFakeTimers();
    vi.spyOn(page.api, 'erase').mockRejectedValue(new SocialError('network'));
    page.write({ 'l/a': card(3), 'l/c': card(7) });
    void page.account.syncNow();
    expect(await page.account.erase()).toBe(false);
    expect(Object.keys((await page.api.pull())!.cards)).toEqual(['l/a']);
    await vi.advanceTimersByTimeAsync(4000);
    expect(Object.keys((await page.api.pull())!.cards).sort()).toEqual(['l/a', 'l/c']);
  });

  it('sends nothing while the server erases, however long it takes', async () => {
    const page = await mount({ 'l/a': card(3) });
    await page.signIn();
    vi.useFakeTimers();
    const erase = page.api.erase.bind(page.api);
    vi.spyOn(page.api, 'erase').mockImplementation(async () => {
      await new Promise((done) => setTimeout(done, 6000));
      await erase();
    });
    const push = vi.spyOn(page.api, 'push');
    page.write({ 'l/a': card(3), 'l/c': card(7) });
    const erased = page.account.erase();
    page.account.changed();
    void page.account.syncNow();
    await vi.advanceTimersByTimeAsync(7000);
    expect(await erased).toBe(true);
    expect(push).not.toHaveBeenCalled();
    expect(await kept(page.api)).toEqual([]);
  });
});

describe('erasing while a write of a closed page is still under way', () => {
  it.each(['the first copy', 'an update'])('erases at once, and %s that arrives late changes nothing', async (kind) => {
    const api = new DemoSyncClient();
    if (kind === 'an update') await api.push('demo-me', { 'l/b': card(4) }, null);
    const write = api.push.bind(api);
    let arrive = async (): Promise<boolean> => true;
    // The page that sent it is closed: the answer reaches no one.
    vi.spyOn(api, 'push').mockImplementationOnce((...sent) => {
      arrive = () => write(...sent);
      return new Promise(() => {});
    });
    await (await mount({ 'l/a': card(3) }, api)).signIn();

    const page = await mount({ 'l/a': card(3) }, api);
    expect(await page.account.erase()).toBe(true);
    page.write({ 'l/c': card(7) });
    await page.account.syncNow();
    expect(await arrive()).toBe(false);
    expect(await kept(api)).toEqual(['l/c']);
  });
});

describe('leaving', () => {
  it('sends what is waiting, then signs out and keeps the progress here', async () => {
    const page = await mount({});
    await page.signIn();
    page.write({ 'l/a': card(6) });
    await page.click('.deconnexion');
    expect(page.shown()).toEqual(['connexion']);
    expect(await page.api.currentUser()).toBeNull();
    expect(Object.keys(page.progress())).toEqual(['l/a']);
    expect(page.status()).toContain('déconnecté');
  });

  it('says so when signing out fails, and stays signed in', async () => {
    const page = await mount({ 'l/a': card(3) });
    await page.signIn();
    vi.spyOn(page.api, 'signOut').mockRejectedValue(new SocialError('network'));
    await page.click('.deconnexion');
    expect(page.status()).toContain("La déconnexion n'a pas abouti");
    expect(page.shown()).toEqual(['connecte']);
  });

  it('signs out when the last sync never gets an answer, and starts afresh at the next sign-in', async () => {
    const page = await mount({ 'l/a': card(3) });
    await page.signIn();
    vi.useFakeTimers();
    const pull = vi.spyOn(page.api, 'pull').mockReturnValue(new Promise(() => {}));
    await page.click('.deconnexion');
    expect(page.status()).toBe('Déconnexion en cours…');
    expect(page.find<HTMLButtonElement>('.deconnexion').disabled).toBe(true);
    await vi.advanceTimersByTimeAsync(4000);
    await settle();
    expect(await page.api.currentUser()).toBeNull();
    expect(page.shown()).toEqual(['connexion']);
    expect(page.status()).toContain('déconnecté');
    expect(page.find<HTMLButtonElement>('.deconnexion').disabled).toBe(false);
    expect(Object.keys(page.progress())).toEqual(['l/a']);

    pull.mockRestore();
    await page.signIn();
    expect(page.status()).toContain('Progression synchronisée');
  });

  it('signs out while the first sync of the page still waits for the server', async () => {
    localStorage.setItem(LINKED_KEY, 'demo-me');
    const api = await signedIn();
    vi.useFakeTimers();
    vi.spyOn(api, 'pull').mockReturnValue(new Promise(() => {}));
    const page = await mount({ 'l/a': card(3) }, api);
    await page.click('.deconnexion');
    await vi.advanceTimersByTimeAsync(4000);
    await settle();
    expect(page.shown()).toEqual(['connexion']);
    expect(page.status()).toContain('déconnecté');
  });

  it('never brings erased cards back from a sync left behind by a sign-out', async () => {
    const page = await mount({ 'l/a': card(3) });
    await page.signIn();
    await page.api.erase();
    vi.useFakeTimers();
    let answer = (_none: null): void => {};
    const pull = vi.spyOn(page.api, 'pull').mockReturnValue(new Promise((resolve) => (answer = resolve)));
    await page.click('.deconnexion');
    await vi.advanceTimersByTimeAsync(4000);
    await settle();
    pull.mockRestore();
    await page.signIn();
    expect(await page.account.erase()).toBe(true);
    page.write({});
    answer(null);
    await settle();
    expect(page.progress()).toEqual({});
    expect(await kept(page.api)).toEqual([]);
  });

  it('drops a sync asked for while signing out, and keeps its words off the page', async () => {
    const page = await mount({ 'l/a': card(3) });
    await page.signIn();
    vi.useFakeTimers();
    const fails: ((error: Error) => void)[] = [];
    const pull = vi.spyOn(page.api, 'pull').mockImplementation(() => new Promise((_, reject) => fails.push(reject)));
    let leave = (): void => {};
    const out = vi.spyOn(page.api, 'signOut').mockImplementation(() => new Promise((resolve) => (leave = resolve)));
    await page.click('.deconnexion');
    await vi.advanceTimersByTimeAsync(4000);
    fails[0]!(new SocialError('network'));
    await settle();
    expect(page.status()).toBe('Déconnexion en cours…');
    await page.click('.synchroniser');
    out.mockRestore();
    await page.api.signOut();
    leave();
    await settle();
    expect(page.shown()).toEqual(['connexion']);

    pull.mockRestore();
    await page.signIn();
    expect(page.status()).toContain('Progression synchronisée');
  });

  it('keeps the word of a sync that fails late off the page once signed out', async () => {
    const page = await mount({ 'l/a': card(3) });
    await page.signIn();
    vi.useFakeTimers();
    let fail = (_error: Error): void => {};
    vi.spyOn(page.api, 'pull').mockReturnValue(new Promise((_, reject) => (fail = reject)));
    await page.click('.deconnexion');
    await vi.advanceTimersByTimeAsync(4000);
    fail(new SocialError('network'));
    await settle();
    expect(page.status()).toContain('déconnecté');
  });

  it('deletes the account only after the reader confirms', async () => {
    const page = await mount({ 'l/a': card(3) });
    await page.signIn();
    const remove = vi.spyOn(page.api, 'deleteAccount');
    page.ask.mockReturnValue(false);
    await page.click('.supprimer-compte');
    expect(remove).not.toHaveBeenCalled();
    page.ask.mockReturnValue(true);
    await page.click('.supprimer-compte');
    expect(remove).toHaveBeenCalledTimes(1);
    expect(page.shown()).toEqual(['connexion']);
    expect(localStorage.getItem(LINKED_KEY)).toBeNull();
    expect(Object.keys(page.progress())).toEqual(['l/a']);
  });

  it('deletes the account when the last sync never gets an answer, and takes one click only', async () => {
    const page = await mount({ 'l/a': card(3) });
    await page.signIn();
    vi.useFakeTimers();
    vi.spyOn(page.api, 'pull').mockReturnValue(new Promise(() => {}));
    await page.click('.synchroniser');
    await page.click('.supprimer-compte');
    expect(page.status()).toBe('Suppression en cours…');
    expect(page.find<HTMLButtonElement>('.supprimer-compte').disabled).toBe(true);
    await vi.advanceTimersByTimeAsync(15_000);
    await settle();
    expect(page.shown()).toEqual(['connexion']);
    expect(page.status()).toContain('Compte supprimé');
    expect(page.find<HTMLButtonElement>('.supprimer-compte').disabled).toBe(false);
    expect(Object.keys(page.progress())).toEqual(['l/a']);
  });

  it('gives the button back when the deletion gets no answer, and says so if it went through after all', async () => {
    const page = await mount({ 'l/a': card(3) });
    await page.signIn();
    vi.useFakeTimers();
    let answer = (): void => {};
    const remove = vi.spyOn(page.api, 'deleteAccount').mockReturnValue(new Promise((resolve) => (answer = resolve)));
    await page.click('.supprimer-compte');
    await vi.advanceTimersByTimeAsync(15_000);
    await settle();
    expect(page.status()).toContain("Le serveur n'a pas répondu");
    expect(page.shown()).toEqual(['connecte']);
    expect(page.find<HTMLButtonElement>('.supprimer-compte').disabled).toBe(false);

    remove.mockRestore();
    await page.api.deleteAccount('demo-me');
    answer();
    await settle();
    expect(page.shown()).toEqual(['connexion']);
    expect(page.status()).toContain('Compte supprimé');
    expect(localStorage.getItem(LINKED_KEY)).toBeNull();
  });

  it('still sends what was waiting when the deletion fails', async () => {
    const page = await mount({});
    await page.signIn();
    vi.useFakeTimers();
    page.write({ 'l/a': card(6) });
    page.account.changed();
    vi.spyOn(page.api, 'deleteAccount').mockRejectedValue(new SocialError('network'));
    await page.click('.supprimer-compte');
    expect(page.status()).toContain("Le serveur n'a pas répondu");
    expect(document.activeElement).toBe(page.find('.supprimer-compte'));
    await vi.advanceTimersByTimeAsync(4000);
    await settle();
    expect(await kept(page.api)).toEqual(['l/a']);
    expect(page.status()).toContain("Le serveur n'a pas répondu");
    await page.click('.synchroniser');
    expect(page.status()).toContain('Progression synchronisée');
  });

  it('syncs nothing after a failed deletion when nothing was waiting', async () => {
    const page = await mount({ 'l/a': card(3) });
    await page.signIn();
    vi.useFakeTimers();
    vi.spyOn(page.api, 'deleteAccount').mockRejectedValue(new SocialError('network'));
    const pull = vi.spyOn(page.api, 'pull');
    await page.click('.supprimer-compte');
    await vi.advanceTimersByTimeAsync(10_000);
    expect(pull).not.toHaveBeenCalled();
  });

  it('takes the cards a slow sync brings before it deletes the account', async () => {
    const page = await mount({ 'l/a': card(3) });
    await page.signIn();
    vi.useFakeTimers();
    let answer = (_saved: { cards: Progress; version: number }): void => {};
    vi.spyOn(page.api, 'pull').mockReturnValueOnce(new Promise((resolve) => (answer = resolve)));
    await page.click('.synchroniser');
    await page.click('.supprimer-compte');
    await vi.advanceTimersByTimeAsync(5000);
    answer({ cards: { 'l/a': card(3), 'l/b': card(4) }, version: 1 });
    await vi.advanceTimersByTimeAsync(0);
    await settle();
    expect(page.status()).toContain('Compte supprimé');
    expect(Object.keys(page.progress()).sort()).toEqual(['l/a', 'l/b']);
  });

  it('says nothing of a deletion that ends once another reader has signed in', async () => {
    const page = await mount({ 'l/a': card(3) });
    await page.signIn();
    vi.useFakeTimers();
    let answer = (): void => {};
    vi.spyOn(page.api, 'deleteAccount').mockReturnValue(new Promise((resolve) => (answer = resolve)));
    await page.click('.supprimer-compte');
    await vi.advanceTimersByTimeAsync(15_000);
    await page.click('.deconnexion');
    vi.spyOn(page.api, 'currentUser').mockResolvedValue({ id: 'autre', email: 'autre@exemple.fr' });
    await page.signIn('123456', 'autre@exemple.fr');
    answer();
    await settle();
    expect(page.shown()).toEqual(['connecte']);
    expect(page.status()).not.toContain('Compte supprimé');
    expect(localStorage.getItem(LINKED_KEY)).toBeNull();
  });

  it('never deletes the account of a reader who signed in while the deletion waited for a sync', async () => {
    const page = await mount({ 'l/a': card(3) });
    await page.signIn();
    vi.useFakeTimers();
    const remove = vi.spyOn(page.api, 'deleteAccount');
    vi.spyOn(page.api, 'pull').mockReturnValue(new Promise(() => {}));
    await page.click('.synchroniser');
    await page.click('.supprimer-compte');
    expect(page.find<HTMLButtonElement>('.deconnexion').disabled).toBe(true);
    // Another tab of the same browser changes the session.
    vi.spyOn(page.api, 'currentUser').mockResolvedValue({ id: 'autre', email: 'autre@exemple.fr' });
    await page.api.confirmLoginCode('autre@exemple.fr', '123456');
    await page.api.signOut();
    await settle();
    await page.click('.activer');
    await vi.advanceTimersByTimeAsync(15_000);
    await settle();
    expect(remove).not.toHaveBeenCalled();
    expect(page.status()).toContain("Rien n'a été supprimé");
    expect(page.find<HTMLButtonElement>('.deconnexion').disabled).toBe(false);
    // The sync left behind does not hold up the one of the new reader.
    const pull = vi.spyOn(page.api, 'pull').mockClear().mockResolvedValue(null);
    await vi.advanceTimersByTimeAsync(4000);
    await settle();
    expect(pull).toHaveBeenCalled();
    expect(page.status()).toContain("Rien n'a été supprimé");
  });

  it('does not tell the next reader of a deletion that got no answer', async () => {
    const page = await mount({ 'l/a': card(3) });
    await page.signIn();
    vi.useFakeTimers();
    vi.spyOn(page.api, 'deleteAccount').mockReturnValue(new Promise(() => {}));
    await page.click('.supprimer-compte');
    vi.spyOn(page.api, 'currentUser').mockResolvedValue({ id: 'autre', email: 'autre@exemple.fr' });
    await page.api.signOut();
    await settle();
    await vi.advanceTimersByTimeAsync(15_000);
    await settle();
    expect(page.find('.adresse').textContent).toBe('autre@exemple.fr');
    expect(page.status()).toBe('');
    expect(page.find<HTMLButtonElement>('.supprimer-compte').disabled).toBe(false);
  });

  it('still says that nothing came back when another tab only signed out', async () => {
    const page = await mount({ 'l/a': card(3) });
    await page.signIn();
    vi.useFakeTimers();
    vi.spyOn(page.api, 'deleteAccount').mockReturnValue(new Promise(() => {}));
    await page.click('.supprimer-compte');
    await page.api.signOut();
    await settle();
    await vi.advanceTimersByTimeAsync(15_000);
    await settle();
    expect(page.shown()).toEqual(['connexion']);
    expect(page.status()).toContain("Le serveur n'a pas répondu");
  });

  it('does not claim that the account is still there when the session is over', async () => {
    const page = await mount({ 'l/a': card(3) });
    await page.signIn();
    page.ask.mockImplementation(() => {
      vi.spyOn(page.api, 'currentUser').mockResolvedValue(null);
      return true;
    });
    await page.click('.supprimer-compte');
    expect(page.status()).toContain("votre compte n'existe peut-être plus");
  });

  it('tells the server request that the page has given up', async () => {
    const page = await mount({ 'l/a': card(3) });
    await page.signIn();
    vi.useFakeTimers();
    const remove = vi.spyOn(page.api, 'deleteAccount').mockReturnValue(new Promise(() => {}));
    await page.click('.supprimer-compte');
    const signal = remove.mock.calls[0]![1]!;
    expect(signal.aborted).toBe(false);
    await vi.advanceTimersByTimeAsync(15_000);
    expect(signal.aborted).toBe(true);
  });

  it('names the account of the click, even when another tab changes it during the question', async () => {
    const page = await mount({ 'l/a': card(3) });
    await page.signIn();
    const remove = vi.spyOn(page.api, 'deleteAccount');
    page.ask.mockImplementation(() => {
      vi.spyOn(page.api, 'currentUser').mockResolvedValue({ id: 'autre', email: 'autre@exemple.fr' });
      return true;
    });
    await page.click('.supprimer-compte');
    expect(remove).toHaveBeenCalledWith('demo-me', expect.any(AbortSignal));
    expect(page.status()).toContain("Rien n'a été supprimé");
  });

  it('leaves the focus where the reader put it, and tells of later syncs once they go on', async () => {
    const page = await mount({ 'l/a': card(3) });
    await page.signIn();
    vi.useFakeTimers();
    vi.spyOn(page.api, 'deleteAccount').mockReturnValue(new Promise(() => {}));
    const elsewhere = document.body.appendChild(document.createElement('input'));
    await page.click('.supprimer-compte');
    elsewhere.focus();
    await vi.advanceTimersByTimeAsync(15_000);
    await settle();
    expect(page.status()).toContain("Le serveur n'a pas répondu");
    expect(document.activeElement).toBe(elsewhere);

    page.write({ 'l/a': card(3), 'l/b': card(4) });
    page.account.changed();
    vi.spyOn(page.api, 'push').mockRejectedValue(new SocialError('progress_too_large'));
    await vi.advanceTimersByTimeAsync(4000);
    await settle();
    expect(page.status()).toContain('trop volumineuse');
  });
});
