// @vitest-environment happy-dom
// Signing out on the duels page, with the markup of the page and a server kept in memory.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CHECK_LIMIT_MS } from '../src/lib/check-code-dom';
import { randomPseudonym, SocialError } from '../src/lib/social';
import { DemoClient } from '../src/lib/social-demo';

const client = new DemoClient();
vi.mock('../src/lib/social-supabase', () => ({ connect: () => client }));
const { mountDefis } = await import('../src/lib/defis-dom');

const settle = async (): Promise<void> => {
  for (let i = 0; i < 50; i += 1) await Promise.resolve();
};

/** The page's own markup, without its components and its embedded lessons. */
function markup(): string {
  const page = readFileSync(join(process.cwd(), 'src', 'pages', 'defis', 'index.astro'), 'utf8');
  return page
    .slice(page.indexOf('<div id="defis"'), page.indexOf('</Base>'))
    .replace(/<script[^>]*\/>/, '<script type="application/json" id="defis-lecons">[]</script>')
    .replace(/<[A-Z]\w*[^>]*\/>/g, '');
}

it('says that signing out is in progress, and takes one click only', async () => {
  document.body.innerHTML = markup();
  const root = document.querySelector<HTMLElement>('#defis')!;
  await client.confirmLoginCode('eleve@exemple.fr', '123456');
  await mountDefis(root);
  const button = root.querySelector<HTMLButtonElement>('.deconnexion')!;
  const status = root.querySelector<HTMLElement>('.etat')!;

  let leave = (): void => {};
  const slow = vi.spyOn(client, 'signOut').mockImplementation(() => new Promise((resolve) => (leave = resolve)));
  button.click();
  await settle();
  expect(status.textContent).toBe('Déconnexion en cours…');
  expect(button.disabled).toBe(true);

  slow.mockRestore();
  await client.signOut();
  leave();
  await settle();
  expect(root.querySelector<HTMLElement>('[data-vue="connexion"]')!.hidden).toBe(false);
  expect(status.textContent).toBe('');
  expect(button.disabled).toBe(false);
});

it('asks for the code of the message, and sends none that cannot be one', async () => {
  document.body.innerHTML = markup();
  const root = document.querySelector<HTMLElement>('#defis')!;
  await mountDefis(root);
  const find = <T extends HTMLElement>(selector: string): T => root.querySelector<T>(selector)!;
  const submit = async (form: string): Promise<void> => {
    find(form).dispatchEvent(new Event('submit', { cancelable: true }));
    await settle();
  };
  const confirm = vi.spyOn(client, 'confirmLoginCode');
  find<HTMLInputElement>('[name="email"]').value = 'eleve@exemple.fr';
  await submit('form.envoi');
  expect(find('form.code').hidden).toBe(false);
  expect(find('.envoye').textContent).toContain('Saisissez ici le code');
  await submit('form.code');
  expect(find('.erreur-code').textContent).toContain('uniquement des chiffres, entre six et dix');
  expect(confirm).not.toHaveBeenCalled();
  const code = find<HTMLInputElement>('form.code [name="code"]');
  code.value = '000000';
  await submit('form.code');
  expect(find('.erreur-code').textContent).toContain('faux ou a expiré');
  expect(document.activeElement).toBe(code);
  code.value = '123 456';
  await submit('form.code');
  expect(confirm).toHaveBeenCalledTimes(2);
  expect(find('.erreur-code').textContent).toBe('');
});

it('takes a code after a reload or a refused resend, and forgets the last refusal', async () => {
  await client.signOut();
  document.body.innerHTML = markup();
  const root = document.querySelector<HTMLElement>('#defis')!;
  await mountDefis(root);
  const find = <T extends HTMLElement>(selector: string): T => root.querySelector<T>(selector)!;
  const send = vi.spyOn(client, 'sendLoginCode').mockRejectedValue(new SocialError('too_many_requests'));
  find<HTMLInputElement>('[name="email"]').value = 'eleve@exemple.fr';
  find('form.envoi').dispatchEvent(new Event('submit', { cancelable: true }));
  await settle();
  expect(find('.suivi-envoi').textContent).toContain('Trop de demandes');
  expect(find('form.code').hidden).toBe(true);
  find('.deja-code').click();
  expect(find('form.code').hidden).toBe(false);
  expect(find('.suivi-envoi').textContent).toBe('');
  expect(send).toHaveBeenCalledTimes(1);

  const code = find<HTMLInputElement>('form.code [name="code"]');
  code.value = '12345';
  find('form.code').dispatchEvent(new Event('submit', { cancelable: true }));
  await settle();
  expect(find('.erreur-code').textContent).toContain('uniquement des chiffres, entre six et dix');
  code.value = '123456';
  vi.spyOn(client, 'confirmLoginCode').mockReturnValue(new Promise(() => {}));
  find('form.code').dispatchEvent(new Event('submit', { cancelable: true }));
  await settle();
  expect(find('.erreur-code').textContent).toBe('');
  vi.restoreAllMocks();
});

describe('signing in with a slow or failing server', () => {
  const signIn = client.confirmLoginCode.bind(client);
  /** As the real service does, the sign-in announces itself before the request ends. */
  const announced = async (email: string, code: string): Promise<void> => {
    await signIn(email, code);
    (client as unknown as { listener: (id: string | null) => void }).listener('demo-me');
  };

  /** The sign-in form, with a code typed in. */
  async function open() {
    await client.signOut();
    document.body.innerHTML = markup();
    const root = document.querySelector<HTMLElement>('#defis')!;
    await mountDefis(root);
    const find = <T extends HTMLElement>(selector: string): T => root.querySelector<T>(selector)!;
    find<HTMLInputElement>('[name="email"]').value = 'eleve@exemple.fr';
    find('.deja-code').click();
    find<HTMLInputElement>('form.code [name="code"]').value = '123456';
    const submit = async (): Promise<void> => {
      find('form.code').dispatchEvent(new Event('submit', { cancelable: true }));
      await settle();
    };
    return { find, submit };
  }

  afterEach(async () => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    await client.signOut();
  });

  it('says beside the field only that the student is signed in when the account cannot be shown', async () => {
    const { find, submit } = await open();
    vi.spyOn(client, 'confirmLoginCode').mockImplementation(announced);
    vi.spyOn(client, 'myProfile').mockRejectedValue(new SocialError('network'));
    const done = submit();
    expect(find('.suivi-code').textContent).toBe('Connexion en cours…');
    await done;
    expect(find('.erreur-code').textContent).toContain('Vous êtes connecté');
    expect(find('.suivi-code').textContent).toBe('');
    expect(find('.etat').textContent).toBe('');
  });

  it('says so too when the reading of the announcement fails last', async () => {
    const { find, submit } = await open();
    vi.spyOn(client, 'confirmLoginCode').mockImplementation(announced);
    let fail = (): void => {};
    vi.spyOn(client, 'myProfile')
      .mockReturnValueOnce(new Promise((_, reject) => (fail = () => reject(new SocialError('network')))))
      .mockRejectedValue(new SocialError('network'));
    await submit();
    expect(find('.erreur-code').textContent).toContain('Vous êtes connecté');
    fail();
    await settle();
    expect(find('.etat').textContent).toBe('');
  });

  it('says that the code is wrong when the old one is sent again after signing out', async () => {
    const { find, submit } = await open();
    await submit();
    expect(find('[data-vue="connexion"]').hidden).toBe(true);
    find('.donnees .deconnexion').click();
    await settle();
    vi.spyOn(client, 'confirmLoginCode').mockRejectedValue(new SocialError('bad_login_code'));
    await submit();
    expect(find('.erreur-code').textContent).toContain('faux ou a expiré');
  });

  it('says what fails when another tab signs in while a code has no answer', async () => {
    const { find, submit } = await open();
    vi.useFakeTimers();
    vi.spyOn(client, 'confirmLoginCode').mockReturnValue(new Promise(() => {}));
    await submit();
    await vi.advanceTimersByTimeAsync(CHECK_LIMIT_MS);
    await settle();
    vi.spyOn(client, 'myProfile').mockRejectedValue(new SocialError('network'));
    await announced('eleve@exemple.fr', '123456');
    await settle();
    expect(find('.etat').textContent).toContain("n'a pas répondu");
  });

  it.each(['ends', 'fails'])('leaves the view the student opened when the second reading %s', async (how) => {
    await signIn('eleve@exemple.fr', '123456');
    if (!(await client.myProfile())) await client.createProfile('demo-me', randomPseudonym(() => 0));
    const { find, submit } = await open();
    vi.spyOn(client, 'confirmLoginCode').mockImplementation(announced);
    const duels = client.duels.bind(client);
    let end = (): void => {};
    let bothStarted = (): void => {};
    const second = new Promise<void>((resolve) => (bothStarted = resolve));
    let reads = 0;
    vi.spyOn(client, 'duels').mockImplementation(async () => {
      reads += 1;
      if (reads === 1) await second;
      else {
        bothStarted();
        await new Promise<void>((resolve, reject) => {
          end = how === 'ends' ? resolve : () => reject(new SocialError('network'));
        });
      }
      return duels();
    });
    await submit();
    expect(reads).toBe(2);
    expect(find('[data-vue="accueil"]').hidden).toBe(false);
    find('.changer-pseudo').click();
    end();
    await settle();
    expect(find('[data-vue="pseudonyme"]').hidden).toBe(false);
    expect(find('.erreur-code').textContent).toBe('');
  });

  it('forgets that message once the account appears after all', async () => {
    const { find, submit } = await open();
    vi.useFakeTimers();
    let answer = (): void => {};
    vi.spyOn(client, 'myProfile').mockReturnValueOnce(new Promise((resolve) => (answer = () => resolve(null))));
    await submit();
    await vi.advanceTimersByTimeAsync(CHECK_LIMIT_MS);
    await settle();
    expect(find('.erreur-code').textContent).toContain('Vous êtes connecté');
    answer();
    await settle();
    expect(find('[data-vue="connexion"]').hidden).toBe(true);
    expect(find('.erreur-code').textContent).toBe('');
  });

  it('leaves the student where they are when an earlier code is accepted late', async () => {
    const { find, submit } = await open();
    vi.useFakeTimers();
    let accept = (): void => {};
    vi.spyOn(client, 'confirmLoginCode').mockReturnValueOnce(new Promise((resolve) => (accept = resolve)));
    await submit();
    await vi.advanceTimersByTimeAsync(CHECK_LIMIT_MS);
    await settle();
    await submit();
    expect(find('[data-vue="connexion"]').hidden).toBe(true);
    const read = vi.spyOn(client, 'currentUser');
    accept();
    await settle();
    expect(read).not.toHaveBeenCalled();
  });
});

describe('choosing the pseudonym', () => {
  /** A new account, signed in, on the pseudonym screen. */
  async function open(): Promise<<T extends HTMLElement>(selector: string) => T> {
    await client.confirmLoginCode('eleve@exemple.fr', '123456');
    await client.deleteAccount('demo-me');
    await client.confirmLoginCode('eleve@exemple.fr', '123456');
    document.body.innerHTML = markup();
    const root = document.querySelector<HTMLElement>('#defis')!;
    await mountDefis(root);
    const find = <T extends HTMLElement>(selector: string): T => root.querySelector<T>(selector)!;
    expect(find('[data-vue="pseudonyme"]').hidden).toBe(false);
    return find;
  }
  const buttons = ['.garder', '.relancer', '[data-vue="pseudonyme"] .supprimer'];

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('says that it is being saved, and takes one tap only', async () => {
    const find = await open();
    let finish = (): void => {};
    const save = vi
      .spyOn(client, 'createProfile')
      .mockImplementation(() => new Promise((resolve) => (finish = resolve)));
    find('.garder').click();
    find('.garder').click();
    await settle();
    expect(find('.suivi-pseudo').textContent).toBe('Enregistrement…');
    for (const button of buttons) expect(find<HTMLButtonElement>(button).disabled).toBe(true);
    expect(save).toHaveBeenCalledTimes(1);
    save.mockRestore();
    await client.createProfile('demo-me', { noun: 1, adjective: 1 });
    finish();
    await settle();
    expect(find('[data-vue="accueil"]').hidden).toBe(false);
    expect(find('.suivi-pseudo').textContent).toBe('');
    for (const button of buttons) expect(find<HTMLButtonElement>(button).disabled).toBe(false);
  });

  it('says beside the buttons that saving failed, and one more tap is enough', async () => {
    const find = await open();
    vi.spyOn(client, 'createProfile').mockRejectedValueOnce(new SocialError('network'));
    find('.garder').click();
    await settle();
    expect(find('.suivi-pseudo').textContent).toContain("n'a pas répondu");
    find('.garder').click();
    await settle();
    expect(find('[data-vue="accueil"]').hidden).toBe(false);
  });

  it('says it there too when the page cannot be read after saving', async () => {
    const find = await open();
    vi.spyOn(client, 'friends').mockRejectedValueOnce(new SocialError('network'));
    find('.garder').click();
    await settle();
    expect(find('.suivi-pseudo').textContent).toContain("n'a pas répondu");
    find('.garder').click();
    await settle();
    expect(find('[data-vue="accueil"]').hidden).toBe(false);
  });

  it('gives the buttons back when the server never answers', async () => {
    const find = await open();
    vi.useFakeTimers();
    vi.spyOn(client, 'createProfile').mockReturnValueOnce(new Promise(() => {}));
    find('.garder').click();
    await vi.advanceTimersByTimeAsync(20_000);
    expect(find('.suivi-pseudo').textContent).toContain("n'a pas répondu");
    expect(find<HTMLButtonElement>('.garder').disabled).toBe(false);
  });

  it('changes the pseudonym when an earlier save went through without its answer', async () => {
    const find = await open();
    const create = vi.spyOn(client, 'createProfile').mockImplementationOnce(async (me, parts) => {
      await client.changePseudonym(me, parts);
      throw new SocialError('network');
    });
    find('.garder').click();
    await settle();
    expect(find('.suivi-pseudo').textContent).toContain("n'a pas répondu");
    find('.relancer').click();
    const wanted = find('.pseudo').textContent;
    find('.garder').click();
    await settle();
    expect(create).toHaveBeenCalledTimes(1);
    expect(find('.moi').textContent).toBe(wanted);
  });

  it('writes nothing once it has given up', async () => {
    const find = await open();
    vi.useFakeTimers();
    let answer = (): void => {};
    vi.spyOn(client, 'myProfile').mockReturnValueOnce(new Promise((resolve) => (answer = () => resolve(null))));
    const create = vi.spyOn(client, 'createProfile');
    const change = vi.spyOn(client, 'changePseudonym');
    find('.garder').click();
    await vi.advanceTimersByTimeAsync(20_000);
    answer();
    await settle();
    expect(create).not.toHaveBeenCalled();
    expect(change).not.toHaveBeenCalled();
  });

  it('leaves the student where they are when an abandoned save ends', async () => {
    const find = await open();
    vi.useFakeTimers();
    let finish = (): void => {};
    vi.spyOn(client, 'createProfile').mockReturnValueOnce(new Promise((resolve) => (finish = resolve)));
    find('.garder').click();
    await vi.advanceTimersByTimeAsync(20_000);
    find('.garder').click();
    await settle();
    expect(find('[data-vue="accueil"]').hidden).toBe(false);
    find('.changer-pseudo').click();
    finish();
    await settle();
    expect(find('[data-vue="pseudonyme"]').hidden).toBe(false);
    expect(find('.sans-pseudo').hidden).toBe(true);
  });

  it('forgets an old failure when the screen opens again', async () => {
    const find = await open();
    vi.spyOn(client, 'createProfile').mockRejectedValueOnce(new SocialError('network'));
    find('.garder').click();
    await settle();
    expect(find('.suivi-pseudo').textContent).not.toBe('');
    await client.createProfile('demo-me', { noun: 1, adjective: 1 });
    await client.signOut();
    await settle();
    await client.confirmLoginCode('eleve@exemple.fr', '123456');
    find<HTMLInputElement>('form.code [name="code"]').value = '123456';
    find('form.code').dispatchEvent(new Event('submit', { cancelable: true }));
    await settle();
    find('.changer-pseudo').click();
    expect(find('.suivi-pseudo').textContent).toBe('');
  });

  it('cancels the request it has given up on', async () => {
    const find = await open();
    vi.useFakeTimers();
    const create = vi.spyOn(client, 'createProfile').mockReturnValueOnce(new Promise(() => {}));
    find('.garder').click();
    await settle();
    const signal = create.mock.calls[0]?.[2];
    expect(signal?.aborted).toBe(false);
    await vi.advanceTimersByTimeAsync(20_000);
    expect(signal?.aborted).toBe(true);
  });

  it('says that the account is deleted even when the answer comes late', async () => {
    const find = await open();
    vi.useFakeTimers();
    vi.stubGlobal('confirm', () => true);
    const real = client.deleteAccount.bind(client);
    let finish = (): void => {};
    vi.spyOn(client, 'deleteAccount').mockImplementationOnce(async () => {
      await new Promise<void>((resolve) => (finish = resolve));
      await real('demo-me');
      await client.signOut();
    });
    find('[data-vue="pseudonyme"] .supprimer').click();
    await vi.advanceTimersByTimeAsync(20_000);
    expect(find('.suivi-pseudo').textContent).toContain("n'a pas répondu");
    finish();
    await settle();
    expect(find('[data-vue="connexion"]').hidden).toBe(false);
    expect(find('.etat').textContent).toBe('Compte supprimé.');
    vi.unstubAllGlobals();
  });

  it.each(['during', 'after', 'failed after'])('drops a reading started before the save that ends %s it', async (when) => {
    const find = await open();
    // A sign-in announced twice reads the page twice: hold the second reading.
    find('.donnees .deconnexion').click();
    await settle();
    const signIn = client.confirmLoginCode.bind(client);
    const listener = (client as unknown as { listener: (id: string | null) => void }).listener;
    vi.spyOn(client, 'confirmLoginCode').mockImplementationOnce(async (email, code) => {
      await signIn(email, code);
      listener('demo-me');
      listener('demo-me');
    });
    let answer = (): void => {};
    let fail = (): void => {};
    const read = client.myProfile.bind(client);
    let reads = 0;
    vi.spyOn(client, 'myProfile').mockImplementation(() => {
      reads += 1;
      if (reads !== 2) return read();
      return new Promise((resolve, reject) => {
        answer = () => resolve(null);
        fail = () => reject(new SocialError('network'));
      });
    });
    find<HTMLInputElement>('[name="email"]').value = 'eleve@exemple.fr';
    find('.deja-code').click();
    find<HTMLInputElement>('form.code [name="code"]').value = '123456';
    find('form.code').dispatchEvent(new Event('submit', { cancelable: true }));
    await settle();
    expect(reads).toBe(2);
    expect(find('[data-vue="pseudonyme"]').hidden).toBe(false);

    const create = client.createProfile.bind(client);
    let save = (): void => {};
    vi.spyOn(client, 'createProfile').mockImplementationOnce(async (me, parts) => {
      await new Promise<void>((resolve) => (save = resolve));
      await create(me, parts);
    });
    find('.garder').click();
    await settle();
    if (when === 'during') {
      answer();
      await settle();
      expect(find('.suivi-pseudo').textContent).toBe('Enregistrement…');
    }
    save();
    await settle();
    if (when === 'failed after') fail();
    else answer();
    await settle();
    expect(find('[data-vue="accueil"]').hidden).toBe(false);
    expect(find('.etat').textContent).toBe('');
  });

  it('lets the student delete the account before choosing', async () => {
    const find = await open();
    const ask = vi.fn((_question: string) => true);
    vi.stubGlobal('confirm', ask);
    const remove = vi.spyOn(client, 'deleteAccount').mockRejectedValueOnce(new SocialError('network'));
    const button = find('[data-vue="pseudonyme"] .supprimer');
    button.click();
    await settle();
    expect(find('.suivi-pseudo').textContent).toContain("n'a pas répondu");
    button.click();
    await settle();
    expect(ask.mock.calls[0]?.[0]).toContain('progression enregistrée sur le serveur');
    expect(remove).toHaveBeenCalledTimes(2);
    expect(find('[data-vue="connexion"]').hidden).toBe(false);
    expect(find('.etat').textContent).toBe('Compte supprimé.');
    vi.unstubAllGlobals();
  });
});

it('deletes the account from « Mes données » in one click, and gives the button back when nothing answers', async () => {
  document.body.innerHTML = markup();
  const root = document.querySelector<HTMLElement>('#defis')!;
  await client.confirmLoginCode('eleve@exemple.fr', '123456');
  await mountDefis(root);
  const button = root.querySelector<HTMLButtonElement>('.donnees .supprimer')!;
  const status = root.querySelector<HTMLElement>('.etat')!;
  const note = root.querySelector<HTMLElement>('.suivi-donnees')!;
  vi.useFakeTimers();
  vi.stubGlobal('confirm', () => true);
  try {
    let answer = (): void => {};
    vi.spyOn(client, 'deleteAccount').mockReturnValue(new Promise((resolve) => (answer = resolve)));
    button.click();
    await settle();
    expect(note.textContent).toBe('Suppression en cours…');
    expect(button.disabled).toBe(true);
    await vi.advanceTimersByTimeAsync(15_000);
    await settle();
    expect(note.textContent).toContain("Le serveur n'a pas répondu");
    expect(button.disabled).toBe(false);
    expect(document.activeElement).toBe(button);

    await client.signOut();
    answer();
    await settle();
    expect(status.textContent).toBe('Compte supprimé.');
    expect(note.textContent).toBe('');
    expect(root.querySelector<HTMLElement>('[data-vue="connexion"]')!.hidden).toBe(false);
  } finally {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  }
});

it('forgets a failed deletion once the student has signed out', async () => {
  document.body.innerHTML = markup();
  const root = document.querySelector<HTMLElement>('#defis')!;
  await client.confirmLoginCode('eleve@exemple.fr', '123456');
  await mountDefis(root);
  const note = root.querySelector<HTMLElement>('.suivi-donnees')!;
  vi.stubGlobal('confirm', () => true);
  vi.spyOn(client, 'deleteAccount').mockRejectedValueOnce(new SocialError('network'));
  try {
    root.querySelector<HTMLButtonElement>('.donnees .supprimer')!.click();
    await settle();
    expect(note.textContent).toContain("Le serveur n'a pas répondu");
    root.querySelector<HTMLButtonElement>('.donnees .deconnexion')!.click();
    await settle();
    expect(root.querySelector<HTMLElement>('[data-vue="connexion"]')!.hidden).toBe(false);
    expect(note.textContent).toBe('');
  } finally {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  }
});

it('keeps the failure of a deletion for the return of the student, and names the account of the click', async () => {
  document.body.innerHTML = markup();
  const root = document.querySelector<HTMLElement>('#defis')!;
  await client.confirmLoginCode('eleve@exemple.fr', '123456');
  if (!(await client.myProfile())) await client.createProfile('demo-me', { noun: 0, adjective: 0 });
  await client.addFriend('A1B2C3D4E5');
  await mountDefis(root);
  vi.useFakeTimers();
  vi.stubGlobal('confirm', () => true);
  const remove = vi.spyOn(client, 'deleteAccount').mockReturnValue(new Promise(() => {}));
  try {
    root.querySelector<HTMLButtonElement>('.donnees .supprimer')!.click();
    await settle();
    expect(remove).toHaveBeenCalledWith('demo-me', expect.any(AbortSignal));
    root.querySelector<HTMLButtonElement>('.amis button')!.click();
    await vi.advanceTimersByTimeAsync(15_000);
    root.querySelector<HTMLButtonElement>('[data-vue="nouveau"] .retour')!.click();
    await settle();
    expect(root.querySelector('.suivi-donnees')!.textContent).toContain("Le serveur n'a pas répondu");
  } finally {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  }
});

describe('another tab changes the student during a deletion', () => {
  const other = { id: 'autre', email: 'autre@exemple.fr' };
  let tell = (_user: string | null): void => {};

  async function open() {
    document.body.innerHTML = markup();
    const root = document.querySelector<HTMLElement>('#defis')!;
    await client.confirmLoginCode('eleve@exemple.fr', '123456');
    if (!(await client.myProfile())) await client.createProfile('demo-me', { noun: 0, adjective: 0 });
    vi.spyOn(client, 'onSignInChange').mockImplementation((listener) => (tell = listener));
    const restart = vi.fn();
    const alert = vi.fn();
    vi.stubGlobal('alert', alert);
    await mountDefis(root, restart);
    expect(restart).not.toHaveBeenCalled();
    return { root, restart, alert, remove: root.querySelector<HTMLButtonElement>('.donnees .supprimer')! };
  }

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('says that nothing was deleted, then starts the page afresh', async () => {
    const page = await open();
    vi.stubGlobal('confirm', () => {
      vi.spyOn(client, 'currentUser').mockResolvedValue(other);
      return true;
    });
    page.remove.click();
    await settle();
    expect(page.alert).toHaveBeenCalledTimes(1);
    expect(page.alert.mock.calls[0]![0]).toContain("Rien n'a été supprimé");
    expect(page.restart).toHaveBeenCalled();
  });

  it('says it too when the other tab only signed out, and shows the sign-in form', async () => {
    const page = await open();
    vi.stubGlobal('confirm', () => {
      vi.spyOn(client, 'currentUser').mockResolvedValue(null);
      return true;
    });
    page.remove.click();
    await settle();
    expect(page.alert).toHaveBeenCalledTimes(1);
    expect(page.alert.mock.calls[0]![0]).toContain("votre compte n'existe peut-être plus");
    expect(page.restart).not.toHaveBeenCalled();
    expect(page.root.querySelector<HTMLElement>('[data-vue="connexion"]')!.hidden).toBe(false);
  });

  it('starts afresh when the other tab signs out, but not when this page does', async () => {
    const page = await open();
    tell(null);
    expect(page.restart).toHaveBeenCalledTimes(1);

    page.restart.mockClear();
    const real = client.signOut.bind(client);
    vi.spyOn(client, 'signOut').mockImplementation(async () => {
      await real();
      tell(null);
    });
    page.root.querySelector<HTMLButtonElement>('.donnees .deconnexion')!.click();
    await settle();
    expect(page.root.querySelector<HTMLElement>('[data-vue="connexion"]')!.hidden).toBe(false);
    expect(page.restart).not.toHaveBeenCalled();
  });

  it('does not start afresh when this page deletes the account', async () => {
    const page = await open();
    vi.stubGlobal('confirm', () => true);
    const real = client.deleteAccount.bind(client);
    vi.spyOn(client, 'deleteAccount').mockImplementation(async (account) => {
      await real(account);
      tell(null);
    });
    page.remove.click();
    await settle();
    expect(page.root.querySelector('.etat')!.textContent).toBe('Compte supprimé.');
    expect(page.restart).not.toHaveBeenCalled();
  });

  it('starts afresh as soon as the change is announced, even while a deletion waits', async () => {
    const page = await open();
    vi.useFakeTimers();
    vi.stubGlobal('confirm', () => true);
    let refuse = (_error: Error): void => {};
    vi.spyOn(client, 'deleteAccount').mockReturnValue(new Promise((_, reject) => (refuse = reject)));
    page.remove.click();
    await settle();
    vi.spyOn(client, 'currentUser').mockResolvedValue(other);
    tell('autre');
    await settle();
    expect(page.restart).toHaveBeenCalledTimes(1);

    // Past the limit, a refusal says nothing more.
    await vi.advanceTimersByTimeAsync(15_000);
    refuse(new SocialError('other_account'));
    await settle();
    expect(page.alert).not.toHaveBeenCalled();
  });
});
