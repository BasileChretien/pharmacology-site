// The optional account on the review page: sign in by e-mail, keep the progress of this
// device and of the server in step, sign out, delete the account.
import { isEmail, SocialError, type SocialErrorKind } from './social';
import type { KeyValueStore } from './progress-store';
import type { Progress } from './srs';
import { mergeProgress, sameProgress, synchronize, type SyncApi } from './sync';

/** What the page lends: its progress, and a way to take a merged one. */
export interface AccountHooks {
  read: () => Progress;
  write: (progress: Progress) => void;
  /** Asks the reader a yes-or-no question. */
  ask: (question: string) => boolean;
  /** Where the id of the account this device last synced with is kept. */
  store: KeyValueStore;
}

export interface Account {
  /** The progress changed on this device: it is sent a little later. */
  changed: () => void;
  /**
   * Removes the progress kept on the server, if a student is signed in. False when the
   * server could not be reached: its copy is still there.
   */
  erase: () => Promise<boolean>;
  /** Syncs now; resolves when done, whatever the outcome. */
  syncNow: () => Promise<void>;
}

/** The account whose progress this device holds, so that two accounts are never mixed unasked. */
export const LINKED_KEY = 'compte-synchronise';

/** Answers come in bursts: one write a little after the last of them. */
export const SEND_DELAY_MS = 4000;

const ERRORS: Partial<Record<SocialErrorKind, string>> = {
  bad_login_code: 'Ce code de connexion est faux ou a expiré. Demandez-en un nouveau.',
  too_many_requests: 'Trop de demandes en peu de temps. Réessayez dans quelques minutes.',
};
const OFFLINE =
  "Le serveur n'a pas répondu. Votre progression reste sur cet appareil et sera envoyée à la prochaine synchronisation.";
const hour = new Intl.DateTimeFormat('fr-FR', { timeStyle: 'short' });

export function mountAccount(
  root: HTMLElement,
  api: SyncApi,
  hooks: AccountHooks,
  now: () => Date = () => new Date(),
): Account {
  const find = <T extends HTMLElement>(selector: string): T | null => root.querySelector<T>(selector);
  const status = find('.etat-compte');
  const send = find<HTMLFormElement>('form.envoi');
  const confirm = find<HTMLFormElement>('form.code');
  const emailInput = find<HTMLInputElement>('[name="email"]');
  let me: string | null = null;
  let running: Promise<void> | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;

  const say = (text: string): void => {
    if (status) status.textContent = text;
  };
  const explain = (error: unknown): string =>
    (error instanceof SocialError ? ERRORS[error.kind] : undefined) ?? OFFLINE;

  function show(view: 'connexion' | 'connecte'): void {
    for (const box of root.querySelectorAll<HTMLElement>('[data-vue]')) box.hidden = box.dataset.vue !== view;
  }

  async function syncOnce(user: string): Promise<void> {
    const sent = hooks.read();
    try {
      const merged = await synchronize(api, user, sent);
      // Cards answered while the server was busy stay: they go out with the next sync.
      const current = hooks.read();
      const result = mergeProgress(current, merged);
      if (!sameProgress(result, current)) hooks.write(result);
      if (!sameProgress(result, merged)) schedule();
      say(`Progression synchronisée à ${hour.format(now())}.`);
    } catch (error) {
      say(explain(error));
    }
  }

  function syncNow(): Promise<void> {
    clearTimeout(timer);
    timer = undefined;
    if (me === null) return Promise.resolve();
    const user = me;
    running ??= syncOnce(user).finally(() => {
      running = null;
    });
    return running;
  }

  function schedule(): void {
    if (me === null) return;
    clearTimeout(timer);
    timer = setTimeout(() => {
      timer = undefined;
      void syncNow();
    }, SEND_DELAY_MS);
  }

  function linked(): string | null {
    try {
      return hooks.store.getItem(LINKED_KEY);
    } catch {
      return null;
    }
  }

  function link(user: string): void {
    try {
      hooks.store.setItem(LINKED_KEY, user);
    } catch {
      // Storage is blocked: the question comes again at the next sign-in.
    }
  }

  /**
   * A device is tied to an account only on the reader's yes, once. A session opened for
   * the duels, a sign-in link sent by someone else or a second student on a shared device
   * must not send one reader's cards to an account unasked.
   */
  function mayMerge(user: { id: string; email: string }): boolean {
    if (linked() === user.id) return true;
    return hooks.ask(
      `Vous êtes connecté avec ${user.email}. Synchroniser la progression de cet appareil avec ce compte ? Les cartes de l'appareil et celles du compte seront réunies.`,
    );
  }

  async function refresh(): Promise<void> {
    const user = await api.currentUser();
    const before = me;
    if (user === null) {
      me = null;
      clearTimeout(timer);
      return show('connexion');
    }
    if (before !== user.id && !mayMerge(user)) {
      await api.signOut();
      me = null;
      show('connexion');
      return say("Vous n'êtes pas connecté : rien n'a été envoyé ni reçu.");
    }
    me = user.id;
    link(user.id);
    const address = find('.adresse');
    if (address) address.textContent = user.email;
    show('connecte');
    if (before !== me) await syncNow();
  }

  /** Runs one action of the reader; a failure becomes a sentence, never a silent stop. */
  async function attempt(work: () => Promise<void>): Promise<void> {
    try {
      await work();
    } catch (error) {
      say(explain(error));
    }
  }

  send?.addEventListener('submit', (event) => {
    event.preventDefault();
    const email = emailInput?.value ?? '';
    if (!isEmail(email)) return say('Saisissez une adresse e-mail complète, par exemple prenom@exemple.fr.');
    void attempt(async () => {
      await api.sendLoginCode(email, `${location.origin}${location.pathname}`);
      const sentTo = find('.envoye');
      if (sentTo) {
        sentTo.textContent = `Un message vient d'être envoyé à ${email.trim()}. Ouvrez le lien qu'il contient, ou saisissez ici le code reçu.`;
      }
      say('');
      send.hidden = true;
      if (confirm) confirm.hidden = false;
      confirm?.querySelector<HTMLInputElement>('input')?.focus();
    });
  });

  confirm?.addEventListener('submit', (event) => {
    event.preventDefault();
    const code = confirm.querySelector<HTMLInputElement>('input')?.value ?? '';
    void attempt(async () => {
      await api.confirmLoginCode(emailInput?.value ?? '', code);
      confirm.hidden = true;
      if (send) send.hidden = false;
      await refresh();
    });
  });

  find('.autre-adresse')?.addEventListener('click', () => {
    if (confirm) confirm.hidden = true;
    if (send) send.hidden = false;
    emailInput?.focus();
  });

  find('.synchroniser')?.addEventListener('click', () => void syncNow());

  find('.deconnexion')?.addEventListener('click', () => {
    void attempt(async () => {
      // What this device holds goes out first: nothing is lost by signing out.
      await syncNow();
      await api.signOut();
      await refresh();
      say('Vous êtes déconnecté. Votre progression reste sur cet appareil.');
    });
  });

  find('.supprimer-compte')?.addEventListener('click', () => {
    const sure = window.confirm(
      'Supprimer votre compte ? Le serveur efface votre adresse, votre progression et, si vous en avez, votre profil des défis, vos amis et vos duels. La progression de cet appareil est conservée.',
    );
    if (!sure) return;
    void attempt(async () => {
      await api.deleteAccount();
      await refresh();
      say('Compte supprimé. Votre progression reste sur cet appareil.');
    });
  });

  api.onSignInChange((userId) => {
    if (userId !== me) void refresh();
  });
  // A phone that goes to the background may not come back: send what is waiting.
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden' && timer !== undefined) void syncNow();
  });

  void attempt(refresh);

  return {
    changed: schedule,
    syncNow,
    erase: async () => {
      if (me === null) return true;
      clearTimeout(timer);
      try {
        // A sync under way would write the cards back after the erasure: let it end first.
        await running;
        await api.erase(me);
        return true;
      } catch {
        return false;
      }
    },
  };
}
