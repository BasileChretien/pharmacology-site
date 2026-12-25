// The optional account on the review page: sign in by e-mail, keep the progress of this
// device and of the server in step, stop, sign out, delete the account.
import type { KeyValueStore } from './progress-store';
import { isEmail, loginMessageSent, SocialError, type SocialErrorKind } from './social';
import type { Progress } from './srs';
import { mergeProgress, sameProgress, synchronize, type SyncApi } from './sync';
import { overWithin } from './within';
import { trackWrites } from './writes-under-way';

/** What the page lends: its progress, a way to take a merged one, and its storage. */
export interface AccountHooks {
  read: () => Progress;
  write: (progress: Progress) => void;
  /** Asks the reader a yes-or-no question. */
  ask: (question: string) => boolean;
  /** Where the id of the account this device syncs with is kept. */
  store: KeyValueStore;
  /** What to say when the page was opened by a sign-in link that did not work. */
  linkProblem?: string;
}

export interface Account {
  /** Resolves once the page knows, or failed to learn, who is signed in; the first sync may still run. */
  ready: Promise<void>;
  /** The progress changed on this device: it is sent a little later. */
  changed: () => void;
  /**
   * Removes the progress kept on the server, if this device syncs with an account. False
   * when the server could not be reached: its copy is still there.
   */
  erase: () => Promise<boolean>;
  /** Syncs now; resolves when done, whatever the outcome. */
  syncNow: () => Promise<void>;
}

/**
 * The account this device syncs with. Being signed in is not enough: a session opened for
 * the duels, a sign-in link sent by someone else or a second student on a shared device
 * must not send one reader's cards to an account unasked.
 */
export const LINKED_KEY = 'compte-synchronise';

/**
 * The account that last synced this device. Stopping or deleting the account leaves it:
 * the cards are still here, and another account must be asked before it takes them.
 */
export const LAST_KEY = 'compte-dernier';

/**
 * For the page, once it erased the cards of the device: a device that holds nothing and
 * syncs with no account belongs to no one.
 */
export function forgetLastAccount(store: KeyValueStore): void {
  try {
    if (store.getItem(LINKED_KEY) === null) store.removeItem(LAST_KEY);
  } catch {
    // Storage is blocked: there is no mark to remove.
  }
}

/** Answers come in bursts: one write a little after the last of them. */
export const SEND_DELAY_MS = 4000;

/** How long signing out waits for the last sync: the cards stay on the device anyway. */
const LAST_SYNC_LIMIT_MS = 4000;

/** How long erasing waits for the sync under way and for a write left behind by a sign-out. */
const BEFORE_ERASING_LIMIT_MS = 4000;

const ERRORS: Partial<Record<SocialErrorKind, string>> = {
  bad_login_code: 'Ce code de connexion est faux ou a expiré. Demandez-en un nouveau.',
  too_many_requests: 'Trop de demandes en peu de temps. Réessayez dans quelques minutes.',
  progress_too_large:
    'Votre progression est trop volumineuse pour le compte : elle reste sur cet appareil. Exportez-la pour la conserver.',
};
const NO_ANSWER = "Le serveur n'a pas répondu. Vérifiez votre connexion, puis réessayez.";
const SYNC_LATER =
  "Le serveur n'a pas répondu. Votre progression reste sur cet appareil et sera envoyée à la prochaine synchronisation.";
const SIGNING_OUT = 'Déconnexion en cours…';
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
  /** Goes up when the reader signs out here: a sync begun before starts no write and says nothing more. */
  let visit = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  /** The erasure of the server's copy under way: nothing is sent meanwhile. */
  let erasure: { user: string; done: Promise<boolean> } | null = null;
  /** True when a sync was asked for during an erasure: it is due if nothing was erased. */
  let owed = false;
  const writes = trackWrites(api, () => schedule());
  /** True between a sign-in typed on this page and the view that follows it. */
  let signedInHere = false;
  let queue: Promise<void> = Promise.resolve();
  let markReady = (): void => {};
  const ready = new Promise<void>((resolve) => {
    markReady = resolve;
  });

  const say = (text: string): void => {
    if (status) status.textContent = text;
  };
  const explain = (error: unknown, fallback: string): string =>
    (error instanceof SocialError ? ERRORS[error.kind] : undefined) ?? fallback;

  function linked(): string | null {
    try {
      return hooks.store.getItem(LINKED_KEY);
    } catch {
      return null;
    }
  }

  function setLinked(user: string | null): void {
    try {
      if (user === null) return hooks.store.removeItem(LINKED_KEY);
      // The mark first: a storage that refuses the second write leaves the device untied.
      hooks.store.setItem(LAST_KEY, user);
      hooks.store.setItem(LINKED_KEY, user);
    } catch {
      // Storage is blocked: the device is not tied, and switchOn says so.
    }
  }

  /** True when this device holds cards last synced with another account. */
  function usedByAnother(user: string): boolean {
    if (Object.keys(hooks.read()).length === 0) return false;
    try {
      const last = hooks.store.getItem(LAST_KEY) ?? hooks.store.getItem(LINKED_KEY);
      return last !== null && last !== user;
    } catch {
      return false;
    }
  }

  function switchOn(user: string): void {
    setLinked(user);
    if (linked() !== user) {
      say("La synchronisation a besoin du stockage de ce navigateur, qui est bloqué : elle n'est pas activée.");
    }
  }

  /** True when a student is signed in and this device syncs with their account. */
  const active = (): boolean => me !== null && linked() === me;

  function stopTimer(): void {
    clearTimeout(timer);
    timer = undefined;
  }

  function show(view: 'connexion' | 'connecte'): void {
    for (const box of root.querySelectorAll<HTMLElement>('[data-vue]')) box.hidden = box.dataset.vue !== view;
    const on = active();
    const tie = find('.lier');
    const tied = find('.actif');
    if (tie) tie.hidden = on;
    if (tied) tied.hidden = !on;
  }

  async function syncOnce(user: string): Promise<void> {
    const sent = hooks.read();
    const begun = visit;
    const still = (): boolean => visit === begun && active() && me === user;
    try {
      const server = { pull: (me: string) => api.pull(me), push: writes.push };
      const merged = await synchronize(server, user, sent, () => {
        // Held back by an erasure: what this sync had to send is still due if nothing is erased.
        if (erasure) owed = true;
        return still() && erasure === null;
      });
      // Stopped or signed out meanwhile: what came back is not written on the device.
      if (!still()) return;
      // Cards answered while the server was busy stay: they go out with the next sync.
      const current = hooks.read();
      const result = mergeProgress(current, merged);
      if (!sameProgress(result, current)) hooks.write(result);
      if (!sameProgress(result, merged)) schedule();
      say(`Progression synchronisée à ${hour.format(now())}.`);
    } catch (error) {
      // Signed out meanwhile: the page no longer speaks of that account.
      if (visit === begun && me === user) say(explain(error, SYNC_LATER));
    }
  }

  function syncNow(): Promise<void> {
    stopTimer();
    if (!active()) return Promise.resolve();
    if (erasure) {
      owed = true;
      return Promise.resolve();
    }
    const user = me!;
    if (running) return running;
    const mine = syncOnce(user).finally(() => {
      // A sync left behind by a sign-out must not hide the one that followed it.
      if (running === mine) running = null;
    });
    running = mine;
    return mine;
  }

  /** False when the server did not answer, or when a write still under way could undo the erasure. */
  async function eraseCopy(user: string): Promise<boolean> {
    try {
      const clear = Promise.resolve(running).then(() => writes.firstOver(user));
      if (!(await overWithin(clear, BEFORE_ERASING_LIMIT_MS))) return false;
      await api.erase(user);
      return true;
    } catch {
      return false;
    }
  }

  async function erase(): Promise<boolean> {
    if (!active()) return true;
    const user = me!;
    // Asked twice, it is done once. The erasure of another account ends first.
    while (erasure) {
      if (erasure.user === user) return erasure.done;
      await erasure.done;
    }
    // Nothing is sent from here on: a sync would write the cards back after the erasure.
    owed = timer !== undefined;
    stopTimer();
    const done = eraseCopy(user).then((erased) => {
      erasure = null;
      // The answers whose sending was put off are still to be sent.
      if (!erased && owed) schedule();
      return erased;
    });
    erasure = { user, done };
    return done;
  }

  /** Leaves behind a sync that may never end: the next sign-in starts its own. */
  function abandonSync(): void {
    stopTimer();
    visit += 1;
    running = null;
  }

  function schedule(): void {
    if (!active()) return;
    if (erasure) {
      owed = true;
      return;
    }
    stopTimer();
    timer = setTimeout(() => {
      timer = undefined;
      void syncNow();
    }, SEND_DELAY_MS);
  }

  async function readSession(): Promise<void> {
    const user = await api.currentUser();
    const before = me;
    me = user?.id ?? null;
    const typedHere = signedInHere;
    signedInHere = false;
    if (user === null) {
      stopTimer();
      return show('connexion');
    }
    // Typing the code on this page, on a device no other account synced, is the reader's yes.
    if (typedHere && linked() === null && !usedByAnother(user.id)) switchOn(user.id);
    const address = find('.adresse');
    if (address) address.textContent = user.email;
    const wasActive = before === me && !typedHere;
    show('connecte');
    markReady();
    // Not waited for: a silent server would hold up every later reading of the session.
    if (active() && !wasActive) void syncNow();
  }

  /** One read of the session at a time: sign-in announces itself twice. */
  function refresh(): Promise<void> {
    queue = queue.then(readSession, readSession);
    return queue;
  }

  /** Runs one action of the reader; a failure becomes a sentence, never a silent stop. */
  async function attempt(work: () => Promise<void>, fallback = NO_ANSWER): Promise<void> {
    try {
      await work();
    } catch (error) {
      say(explain(error, fallback));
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
        sentTo.textContent = loginMessageSent(email);
      }
      say('');
      send.hidden = true;
      if (confirm) confirm.hidden = false;
      sentTo?.focus();
    });
  });

  confirm?.addEventListener('submit', (event) => {
    event.preventDefault();
    const code = confirm.querySelector<HTMLInputElement>('input')?.value ?? '';
    void attempt(async () => {
      signedInHere = true;
      try {
        await api.confirmLoginCode(emailInput?.value ?? '', code);
      } catch (error) {
        signedInHere = false;
        throw error;
      }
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

  find('.activer')?.addEventListener('click', () => {
    if (me === null) return;
    const sure =
      !usedByAnother(me) ||
      hooks.ask(
        "Les cartes de cet appareil ont été synchronisées avec un autre compte, ou avec un compte supprimé depuis. Réunir ces cartes avec celles de ce compte ? Si elles ne sont pas les vôtres, répondez non, puis utilisez « Tout effacer ».",
      );
    if (!sure) return;
    switchOn(me);
    show('connecte');
    void syncNow();
  });

  find('.arreter')?.addEventListener('click', () => {
    stopTimer();
    setLinked(null);
    show('connecte');
    say("Cet appareil n'est plus synchronisé. Sa progression et celle du compte sont conservées.");
  });

  find('.synchroniser')?.addEventListener('click', () => void syncNow());

  const leave = find<HTMLButtonElement>('.deconnexion');
  leave?.addEventListener('click', () => {
    leave.disabled = true;
    say(SIGNING_OUT);
    void attempt(async () => {
      // What this device holds goes out first, if the server answers. Otherwise it stays here.
      await overWithin(syncNow(), LAST_SYNC_LIMIT_MS);
      abandonSync();
      say(SIGNING_OUT);
      await api.signOut();
      // Again: the reader may have asked for one meanwhile.
      abandonSync();
      await refresh();
      say('Vous êtes déconnecté. Votre progression reste sur cet appareil.');
    }, "La déconnexion n'a pas abouti. Vérifiez votre connexion, puis réessayez.").finally(() => {
      leave.disabled = false;
    });
  });

  find('.supprimer-compte')?.addEventListener('click', () => {
    const sure = hooks.ask(
      'Supprimer votre compte ? Le serveur efface votre adresse, votre progression et, si vous en avez, votre profil des défis, vos amis et vos duels. Le journal des connexions de Supabase, lui, peut garder votre adresse e-mail. La progression de cet appareil est conservée.',
    );
    if (!sure) return;
    void attempt(async () => {
      stopTimer();
      await running;
      await api.deleteAccount();
      setLinked(null);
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

  // A device tied before the mark existed gets it.
  if (linked() !== null) setLinked(linked());
  void attempt(async () => {
    await refresh();
    if (hooks.linkProblem && me === null) say(hooks.linkProblem);
  }).then(markReady);

  return {
    ready,
    changed: schedule,
    syncNow,
    erase,
  };
}
