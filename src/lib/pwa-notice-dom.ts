// The notice of the installable app: tells the reader that a new version is ready or that the
// offline copy is, and never reloads a page the reader did not ask to reload. The service
// worker registration is passed in, so the notice is tested without one.

/** What the service worker registration reports back. */
export interface WorkerCallbacks {
  /** A new version is installed and waits for the reader's consent. */
  onNeedRefresh: () => void;
  /** The first offline copy is complete. */
  onOfflineReady: () => void;
  /** The new version has taken over this tab, from this tab or from another one. */
  onNeedReload: () => void;
}

/** Registers the worker and returns the function that lets the waiting version in. */
export type RegisterWorker = (callbacks: WorkerCallbacks) => () => Promise<void>;

export interface NoticeOptions {
  register: RegisterWorker;
  standalone: boolean;
  onInstallPage: boolean;
  reload: () => void;
  storage: Pick<Storage, 'getItem' | 'setItem'>;
  /** Where keyboard focus goes when the notice closes under it. */
  focusTarget: HTMLElement | null;
  /** The time in milliseconds; passed in so the quiet period is tested without waiting. */
  now: () => number;
  /** Runs something after a delay: the browser's timer, passed in for the tests. */
  later: (run: () => void, delayMs: number) => void;
  /** Calls back each time the element changes size (rotation, resize, text zoom). */
  watchSize: (element: HTMLElement, onChange: () => void) => void;
  /** The element that makes room for the notice: the page's root. */
  root: HTMLElement;
}

/** Session mark: the reader closed the update offer, so later pages do not repeat it. */
export const DISMISSED_KEY = 'pharmaco:maj-plus-tard';
/**
 * How long a closed offer stays quiet. The mark holds a time, not a version: past this
 * delay the offer returns, on the page where it was closed as on the next ones, so a
 * window left open still hears of the version that waits.
 */
export const QUIET_MS = 60 * 60 * 1000;
const VISIBLE_CLASS = 'avis-visible';
const EMPTY_CLASS = 'vide';

const MESSAGES = {
  update: 'Une nouvelle version du site est prête.',
  elsewhere:
    'Le site a été mis à jour dans un autre onglet. Rechargez cette page quand vous aurez terminé.',
  offline: 'Le site est enregistré sur cet appareil : il fonctionne sans connexion.',
  failed: 'La mise à jour a échoué. Rechargez la page pour réessayer.',
} as const;

type Offer = 'update' | 'reload' | 'none';

/** Milliseconds the offer must still stay quiet; 0 when it may be shown. */
function quietLeft(storage: NoticeOptions['storage'], now: number): number {
  try {
    const closedAt = Number(storage.getItem(DISMISSED_KEY) ?? Number.NaN);
    // A mark from the future means the clock moved back: it says nothing about an hour ago.
    if (!Number.isFinite(closedAt) || closedAt > now) return 0;
    return Math.max(0, closedAt + QUIET_MS - now);
  } catch {
    return 0; // storage refused: the offer is simply shown again
  }
}

function rememberDeclined(storage: NoticeOptions['storage'], now: number): void {
  try {
    storage.setItem(DISMISSED_KEY, String(now));
  } catch {
    // Storage refused: the offer comes back on the next page, which is harmless.
  }
}

export function wireNotice(notice: HTMLElement, options: NoticeOptions): void {
  const text = notice.querySelector<HTMLElement>('[role="status"]');
  const actions = notice.querySelector<HTMLElement>('.actions');
  const updateButton = notice.querySelector<HTMLButtonElement>('button.maj');
  const reloadButton = notice.querySelector<HTMLButtonElement>('button.recharger');
  const closeButton = notice.querySelector<HTMLButtonElement>('button.fermer');
  if (!text || !actions || !updateButton || !reloadButton || !closeButton) return;
  const { root, storage } = options;
  let offer: Offer = 'none';
  let asked = false;
  /** A new version is installed and has not taken over yet. */
  let waiting = false;

  const reserveRoom = (): void => {
    if (offer === 'none' && notice.classList.contains(EMPTY_CLASS)) return;
    root.style.setProperty('--avis-hauteur', `${notice.offsetHeight}px`);
  };

  const say = (message: string, next: Offer): void => {
    offer = next;
    text.textContent = message;
    updateButton.hidden = next !== 'update';
    reloadButton.hidden = next !== 'reload';
    actions.hidden = false;
    notice.classList.remove(EMPTY_CLASS);
    reserveRoom();
    root.classList.add(VISIBLE_CLASS);
  };

  const close = (): void => {
    const hadFocus = notice.contains(document.activeElement);
    const declinedNow = offer === 'update';
    if (declinedNow) rememberDeclined(storage, options.now());
    offer = 'none';
    text.textContent = '';
    actions.hidden = true;
    notice.classList.add(EMPTY_CLASS);
    root.classList.remove(VISIBLE_CLASS);
    if (hadFocus) options.focusTarget?.focus();
    if (declinedNow) options.later(offerUpdate, QUIET_MS);
  };

  /** Shows the waiting version, now or once the quiet hour is over. */
  function offerUpdate(): void {
    if (!waiting || asked || offer !== 'none') return;
    const wait = options.onInstallPage ? 0 : quietLeft(storage, options.now());
    if (wait > 0) options.later(offerUpdate, wait);
    else say(MESSAGES.update, 'update');
  }

  const update = options.register({
    onNeedRefresh: () => {
      waiting = true;
      offerUpdate();
    },
    onOfflineReady: () => {
      // Said only where it was asked for: in the installed app and on the install page.
      if (options.standalone || options.onInstallPage) say(MESSAGES.offline, 'none');
    },
    onNeedReload: () => {
      waiting = false;
      if (asked) options.reload();
      else say(MESSAGES.elsewhere, 'reload');
    },
  });

  options.watchSize(notice, reserveRoom);
  closeButton.addEventListener('click', close);
  reloadButton.addEventListener('click', () => options.reload());
  updateButton.addEventListener('click', () => {
    asked = true;
    updateButton.disabled = true;
    update().catch(() => {
      asked = false;
      updateButton.disabled = false;
      say(MESSAGES.failed, 'none');
    });
  });
}
