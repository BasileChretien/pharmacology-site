// The optional account on the review page: sign in by e-mail, keep the progress of this
// device and of the server in step, stop, sign out, delete the account.
import { keepFocusFor } from './focus-dom';
import type { KeyValueStore } from './progress-store';
import { wireSendCode } from './send-code-dom';
import {
  isLoginCode,
  LOGIN_CODE_MISSING,
  DELETION_REFUSED,
  deletionRefusal,
  refusedDeletion,
  SocialError,
  type SocialErrorKind,
} from './social';
import type { Progress } from './srs';
import { mergeProgress, sameProgress, synchronize, type SyncApi } from './sync';
import { overWithin } from './within';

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
   * Empties the progress kept on the server, if this device syncs with an account. False
   * when the server did not confirm it: its copy may still be there, or be gone when only
   * the answer was lost. The cards of the device are then sent again.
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

/** How long erasing waits for the server's answer. */
const ERASING_LIMIT_MS = 10_000;

/**
 * How long the page waits for the account to be deleted before it says that nothing came back.
 * Before that, it waits as long for a sync under way: it may be bringing cards the server will erase.
 */
const DELETING_LIMIT_MS = 15_000;

const ERRORS: Partial<Record<SocialErrorKind, string>> = {
  ...DELETION_REFUSED,
  bad_login_code: 'Ce code de connexion est faux ou a expiré. Demandez-en un nouveau.',
  too_many_requests: 'Trop de demandes en peu de temps. Réessayez dans quelques minutes.',
  progress_too_large:
    'Votre progression est trop volumineuse pour le compte : elle reste sur cet appareil. Exportez-la pour la conserver.',
};
const NO_ANSWER = "Le serveur n'a pas répondu. Vérifiez votre connexion, puis réessayez.";
const SYNC_LATER =
  "Le serveur n'a pas répondu. Votre progression reste sur cet appareil et sera envoyée à la prochaine synchronisation.";
const SIGNING_OUT = 'Déconnexion en cours…';
const DELETING = 'Suppression en cours…';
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
  const codeInput = confirm?.querySelector<HTMLInputElement>('[name="code"]');
  const codeError = find('.erreur-code');
  let me: string | null = null;
  let running: Promise<void> | null = null;
  /** Goes up when the reader signs out or erases here: a sync begun before starts no write and says nothing more. */
  let visit = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  /** The erasure of the server's copy under way: nothing is sent meanwhile. */
  let erasure: { user: string; done: Promise<boolean> } | null = null;
  /** True between a sign-in typed on this page and the view that follows it. */
  let signedInHere = false;
  /** The account could not be deleted: the syncs that follow leave that on the page until the reader does something else. */
  let failureShown = false;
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
      const merged = await synchronize(api, user, sent, still);
      // Stopped, signed out or erased meanwhile: what came back is not written on the device.
      if (!still()) return;
      // Cards answered while the server was busy stay: they go out with the next sync.
      const current = hooks.read();
      const result = mergeProgress(current, merged);
      if (!sameProgress(result, current)) hooks.write(result);
      if (!sameProgress(result, merged)) schedule();
      if (!failureShown) say(`Progression synchronisée à ${hour.format(now())}.`);
    } catch (error) {
      // Signed out meanwhile: the page no longer speaks of that account.
      if (visit === begun && me === user && !failureShown) say(explain(error, SYNC_LATER));
    }
  }

  function syncNow(): Promise<void> {
    stopTimer();
    if (!active() || erasure) return Promise.resolve();
    const user = me!;
    if (running) return running;
    const mine = syncOnce(user).finally(() => {
      // A sync left behind must not hide the one that followed it.
      if (running === mine) running = null;
    });
    running = mine;
    return mine;
  }

  /** False when the server refused or did not answer in time. */
  async function eraseCopy(user: string): Promise<boolean> {
    let erased = false;
    let inTime = true;
    const request = api
      .erase(user)
      .then(() => {
        erased = true;
      })
      .finally(() => {
        // The page had given up and sent the progress again: this may have erased it since.
        if (!inTime) schedule();
      });
    inTime = await overWithin(request, ERASING_LIMIT_MS);
    return erased;
  }

  async function erase(): Promise<boolean> {
    if (!active()) return true;
    const user = me!;
    // Asked twice, it is done once. The erasure of another account ends first: its wait is bounded.
    while (erasure) {
      if (erasure.user === user) return erasure.done;
      await erasure.done;
    }
    // No sync goes on or starts from here: it would write the cards back after the erasure. A write
    // already sent is refused by the server if it comes after.
    abandonSync();
    const done = eraseCopy(user).then((erased) => {
      erasure = null;
      // What was put off is still to be sent, and the copy may be gone.
      if (!erased) schedule();
      return erased;
    });
    erasure = { user, done };
    return done;
  }

  /** Leaves behind a sync that may never end: the next one starts afresh. */
  function abandonSync(): void {
    stopTimer();
    visit += 1;
    running = null;
  }

  function schedule(): void {
    if (!active() || erasure) return;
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

  /** Beside the field: on a phone, the status line above the form is out of sight. */
  function refuseCode(reason: string): void {
    if (codeError) codeError.textContent = reason;
    codeInput?.focus();
  }

  function askForCode(sentence: string): void {
    const sentTo = find('.envoye');
    if (sentTo) sentTo.textContent = sentence;
    if (codeInput) codeInput.value = '';
    if (codeError) codeError.textContent = '';
    say('');
    if (send) send.hidden = true;
    if (confirm) confirm.hidden = false;
    sentTo?.focus();
  }

  if (send) {
    wireSendCode({
      form: send,
      send: (email, returnTo) => api.sendLoginCode(email, returnTo),
      askForCode,
      explain: (error) => explain(error, NO_ANSWER),
    });
  }

  confirm?.addEventListener('submit', (event) => {
    event.preventDefault();
    const code = codeInput?.value ?? '';
    if (!isLoginCode(code)) return refuseCode(LOGIN_CODE_MISSING);
    if (codeError) codeError.textContent = '';
    void attempt(async () => {
      signedInHere = true;
      try {
        await api.confirmLoginCode(emailInput?.value ?? '', code);
      } catch (error) {
        signedInHere = false;
        return refuseCode(explain(error, NO_ANSWER));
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
    // Says what stopping does, not what the account holds: an erasure without an answer may have emptied it.
    say("Cet appareil n'est plus synchronisé. Cet arrêt n'efface rien, ni sur l'appareil ni sur votre compte.");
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

  /** Even late, past the limit of the button: the page then has no account left to show. */
  async function removeAccount(user: string, signal: AbortSignal): Promise<void> {
    await api.deleteAccount(user, signal);
    if (linked() === user) setLinked(null);
    // Unless another reader signed in meanwhile: the page is theirs.
    if (me !== null && me !== user) return;
    // Again: the reader may have asked for a sync meanwhile.
    abandonSync();
    await refresh();
    say('Compte supprimé. Votre progression reste sur cet appareil.');
  }

  root.addEventListener(
    'click',
    () => {
      failureShown = false;
    },
    { capture: true },
  );

  const remove = find<HTMLButtonElement>('.supprimer-compte');
  remove?.addEventListener('click', () => {
    // The account of this click: another tab may change it while the question or a sync waits.
    const user = me;
    if (user === null) return;
    const sure = hooks.ask(
      'Supprimer votre compte ? Le serveur efface votre adresse, votre progression et, si vous en avez, votre profil des défis, vos amis et vos duels. Le journal des connexions de Supabase, lui, peut garder votre adresse e-mail. Scaleway, qui envoie les codes de connexion, garde aussi votre adresse. La progression de cet appareil est conservée.',
    );
    if (!sure) return;
    const giveFocusBack = keepFocusFor(remove);
    remove.disabled = true;
    if (leave) leave.disabled = true;
    say(DELETING);
    const waiting = timer !== undefined || running !== null;
    void attempt(async () => {
      stopTimer();
      // A sync left behind brings nothing back: the server refuses a write without its account.
      if (running) await overWithin(running, DELETING_LIMIT_MS);
      abandonSync();
      const refusal = deletionRefusal(user, me ?? undefined);
      if (refusal) {
        // The sync left behind may have held up the one of the new reader.
        failureShown = true;
        schedule();
        throw refusal;
      }
      say(DELETING);
      try {
        const limit = new AbortController();
        const removal = removeAccount(user, limit.signal);
        if (!(await overWithin(removal, DELETING_LIMIT_MS))) {
          limit.abort();
          throw new SocialError('network');
        }
        await removal;
      } catch (error) {
        if (me !== null && me !== user && !refusedDeletion(error)) {
          // Another reader has the page: a deletion without an answer was not theirs.
          if (status?.textContent === DELETING) say('');
          return schedule();
        }
        // The account may still be there: what was waiting is still to be sent.
        failureShown = true;
        if (waiting) schedule();
        throw error;
      }
    }).finally(() => {
      remove.disabled = false;
      if (leave) leave.disabled = false;
      if (failureShown) giveFocusBack();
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
    changed: () => {
      failureShown = false;
      schedule();
    },
    syncNow,
    erase,
  };
}
