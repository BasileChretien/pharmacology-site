// Browser wiring of the installable app: registers the service worker, tells the reader when
// a new version is ready, and drives the install page. Runs in the browser only.
import { registerSW } from 'virtual:pwa-register';
import { installAdvice, type InstallAdvice } from './pwa';

/** Chrome's install event; not in the standard DOM types. */
interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
}

const ADVICE_TEXT: Record<InstallAdvice, string> = {
  installed: "Vous utilisez l'application installée.",
  prompt: 'Votre navigateur peut installer l’application : utilisez le bouton ci-dessous.',
  ios: 'Vous êtes sur iPhone ou iPad : suivez les étapes « iPhone et iPad ».',
  android: 'Vous êtes sur Android : suivez les étapes « Android ».',
  other: 'Suivez les étapes qui correspondent à votre appareil.',
};

const standalone = (): boolean =>
  window.matchMedia('(display-mode: standalone)').matches ||
  (navigator as Navigator & { standalone?: boolean }).standalone === true;

const installPage = document.querySelector<HTMLElement>('#installation');

function wireNotice(): void {
  const notice = document.querySelector<HTMLElement>('.avis-app');
  const text = notice?.querySelector<HTMLElement>('[role="status"]');
  const actions = notice?.querySelector<HTMLElement>('.actions');
  const updateButton = notice?.querySelector<HTMLButtonElement>('button.maj');
  const closeButton = notice?.querySelector<HTMLButtonElement>('button.fermer');
  if (!text || !actions || !updateButton || !closeButton) return;

  const say = (message: string, offerUpdate: boolean): void => {
    text.textContent = message;
    updateButton.hidden = !offerUpdate;
    actions.hidden = false;
  };
  closeButton.addEventListener('click', () => {
    text.textContent = '';
    actions.hidden = true;
  });

  const update = registerSW({
    onNeedRefresh: () => say('Une nouvelle version du site est prête.', true),
    onOfflineReady: () => {
      // Said only where it was asked for: in the installed app and on the install page.
      if (standalone() || installPage) {
        say('Le site est enregistré sur cet appareil : il fonctionne sans connexion.', false);
      }
    },
  });
  updateButton.addEventListener('click', () => {
    updateButton.disabled = true;
    update().catch(() => {
      updateButton.disabled = false;
      say('La mise à jour a échoué. Rechargez la page pour réessayer.', false);
    });
  });
}

/** An installed app asks the browser not to evict its data, which holds the progress. */
function protectStorage(): void {
  if (!standalone() || !navigator.storage?.persist) return;
  navigator.storage.persist().catch(() => {
    // Refused or unsupported: storage stays best-effort, as in a browser tab.
  });
}

function wireInstallPage(page: HTMLElement): void {
  const status = page.querySelector<HTMLElement>('.etat');
  const button = page.querySelector<HTMLButtonElement>('button.installer');
  if (!status || !button) return;
  let promptEvent: BeforeInstallPromptEvent | null = null;

  const show = (): void => {
    const advice = installAdvice({
      userAgent: navigator.userAgent,
      standalone: standalone(),
      canPrompt: promptEvent !== null,
      touchPoints: navigator.maxTouchPoints,
    });
    status.textContent = ADVICE_TEXT[advice];
    button.hidden = advice !== 'prompt';
  };

  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault(); // keep the browser's own banner for the reader's tap
    promptEvent = event as BeforeInstallPromptEvent;
    show();
  });
  window.addEventListener('appinstalled', () => {
    promptEvent = null;
    show();
  });
  button.addEventListener('click', () => {
    const event = promptEvent;
    promptEvent = null;
    event?.prompt().then(show, show);
  });
  show();
}

wireNotice();
protectStorage();
if (installPage) wireInstallPage(installPage);
