// @vitest-environment happy-dom
// The notice of the installable app: a new version is ready, or the offline copy is.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  DISMISSED_KEY,
  QUIET_MS,
  wireNotice,
  type WorkerCallbacks,
} from '../src/lib/pwa-notice-dom';

const MARKUP = `
  <a class="skip" href="#contenu">Aller au contenu</a>
  <div class="avis-app vide">
    <p role="status"></p>
    <div class="actions" hidden>
      <button type="button" class="voir maj" hidden>Mettre à jour</button>
      <button type="button" class="voir recharger" hidden>Recharger</button>
      <button type="button" class="fermer">Fermer</button>
    </div>
  </div>
  <main id="contenu" tabindex="-1"><button class="reponse">Valider</button></main>`;

interface Setup {
  notice: HTMLElement;
  worker: WorkerCallbacks;
  update: ReturnType<typeof vi.fn>;
  reload: ReturnType<typeof vi.fn>;
  button: (name: string) => HTMLButtonElement;
  status: () => string;
  /** Runs what the notice asked to run later, once the clock has reached it. */
  runTimers: () => void;
  /** Tells the notice that its size changed, as the browser would. */
  resize: () => void;
}

let clock = 0;

function setup(options: { standalone?: boolean; onInstallPage?: boolean } = {}): Setup {
  document.body.innerHTML = MARKUP;
  const notice = document.querySelector<HTMLElement>('.avis-app')!;
  const update = vi.fn(async () => {});
  const reload = vi.fn();
  let worker: WorkerCallbacks | undefined;
  let timers: { run: () => void; at: number }[] = [];
  let sizeChanged = (): void => {};
  wireNotice(notice, {
    register: (callbacks) => {
      worker = callbacks;
      return update;
    },
    standalone: options.standalone ?? false,
    onInstallPage: options.onInstallPage ?? false,
    reload,
    storage: sessionStorage,
    now: () => clock,
    later: (run, delayMs) => timers.push({ run, at: clock + delayMs }),
    watchSize: (_element, onChange) => {
      sizeChanged = onChange;
    },
    focusTarget: document.querySelector<HTMLElement>('#contenu'),
    root: document.documentElement,
  });
  return {
    notice,
    worker: worker!,
    update,
    reload,
    button: (name) => notice.querySelector<HTMLButtonElement>(`button.${name}`)!,
    status: () => notice.querySelector('[role="status"]')!.textContent ?? '',
    runTimers: () => {
      const due = timers.filter((timer) => timer.at <= clock);
      timers = timers.filter((timer) => timer.at > clock);
      for (const timer of due) timer.run();
    },
    resize: () => sizeChanged(),
  };
}

beforeEach(() => {
  sessionStorage.clear();
  clock = 1_000_000;
  document.documentElement.className = '';
});

describe('update notice', () => {
  it('shows nothing until the worker has something to say', () => {
    const { notice, status } = setup();
    expect(status()).toBe('');
    expect(notice.classList.contains('vide')).toBe(true);
    expect(notice.querySelector<HTMLElement>('.actions')!.hidden).toBe(true);
  });

  it('offers the update and waits for the reader', () => {
    const { notice, worker, update, reload, button, status } = setup();
    worker.onNeedRefresh();
    expect(status()).toContain('nouvelle version');
    expect(notice.classList.contains('vide')).toBe(false);
    expect(button('maj').hidden).toBe(false);
    expect(button('recharger').hidden).toBe(true);
    expect(update).not.toHaveBeenCalled();
    expect(reload).not.toHaveBeenCalled();
  });

  it('reloads the tab where the reader asked for the update', () => {
    const { worker, update, reload, button } = setup();
    worker.onNeedRefresh();
    button('maj').click();
    expect(update).toHaveBeenCalledOnce();
    worker.onNeedReload();
    expect(reload).toHaveBeenCalledOnce();
  });

  it('never reloads a tab where the reader did not ask: it offers to', () => {
    // The update was accepted in another tab; this one may hold a quiz in progress.
    const { worker, reload, button, status } = setup();
    worker.onNeedRefresh();
    worker.onNeedReload();
    expect(reload).not.toHaveBeenCalled();
    expect(status()).toContain('autre onglet');
    expect(button('maj').hidden).toBe(true);
    expect(button('recharger').hidden).toBe(false);
    button('recharger').click();
    expect(reload).toHaveBeenCalledOnce();
  });

  it('says so when the update fails, and lets the reader try again', async () => {
    const { worker, update, button, status } = setup();
    update.mockRejectedValueOnce(new Error('offline'));
    worker.onNeedRefresh();
    button('maj').click();
    await vi.waitFor(() => expect(status()).toContain('échoué'));
    expect(button('maj').disabled).toBe(false);
  });
});

describe('closing the notice', () => {
  it('empties it and sends keyboard focus to the content, not to nowhere', () => {
    const { notice, worker, button, status } = setup();
    worker.onNeedRefresh();
    button('fermer').focus();
    button('fermer').click();
    expect(status()).toBe('');
    expect(notice.classList.contains('vide')).toBe(true);
    expect(document.activeElement).toBe(document.querySelector('#contenu'));
  });

  it('leaves focus alone when the reader was elsewhere', () => {
    const { worker, button } = setup();
    const answer = document.querySelector<HTMLButtonElement>('.reponse')!;
    worker.onNeedRefresh();
    answer.focus();
    button('fermer').click();
    expect(document.activeElement).toBe(answer);
  });

  it('does not bring a declined update back on the next page', () => {
    const first = setup();
    first.worker.onNeedRefresh();
    first.button('fermer').click();
    expect(sessionStorage.getItem(DISMISSED_KEY)).not.toBeNull();

    const next = setup();
    next.worker.onNeedRefresh();
    expect(next.status()).toBe('');
  });

  it('offers again after a while, so a window left open still hears of later versions', () => {
    const first = setup();
    first.worker.onNeedRefresh();
    first.button('fermer').click();

    clock += QUIET_MS - 1;
    const soon = setup();
    soon.worker.onNeedRefresh();
    expect(soon.status()).toBe('');

    clock += 1;
    const later = setup();
    later.worker.onNeedRefresh();
    expect(later.status()).toContain('nouvelle version');
  });

  it('offers again when the saved mark cannot be read as a time', () => {
    sessionStorage.setItem(DISMISSED_KEY, 'oui');
    const { worker, status } = setup();
    worker.onNeedRefresh();
    expect(status()).toContain('nouvelle version');
  });

  it('still offers a declined update on the install page', () => {
    sessionStorage.setItem(DISMISSED_KEY, String(clock));
    const { worker, status } = setup({ onInstallPage: true });
    worker.onNeedRefresh();
    expect(status()).toContain('nouvelle version');
  });

  it('still tells a tab that declined when the site changed under it', () => {
    sessionStorage.setItem(DISMISSED_KEY, String(clock));
    const { worker, status } = setup();
    worker.onNeedRefresh();
    worker.onNeedReload();
    expect(status()).toContain('autre onglet');
  });
});

describe('offline-ready message', () => {
  it('stays quiet in a browser tab', () => {
    const { worker, status } = setup();
    worker.onOfflineReady();
    expect(status()).toBe('');
  });

  it('is said in the installed app and on the install page', () => {
    for (const options of [{ standalone: true }, { onInstallPage: true }]) {
      const { worker, status, button } = setup(options);
      worker.onOfflineReady();
      expect(status()).toContain('sans connexion');
      expect(button('maj').hidden).toBe(true);
    }
  });
});

describe('room for the notice', () => {
  it('marks the page while the notice shows, so focused controls are not covered', () => {
    const { worker, button } = setup();
    worker.onNeedRefresh();
    expect(document.documentElement.classList.contains('avis-visible')).toBe(true);
    button('fermer').click();
    expect(document.documentElement.classList.contains('avis-visible')).toBe(false);
  });
});

describe('notice in the page layout', () => {
  const layout = readFileSync(join(process.cwd(), 'src/layouts/Base.astro'), 'utf8');
  const css = readFileSync(join(process.cwd(), 'src/styles/global.css'), 'utf8');

  it('comes before the header in keyboard order and is no landmark', () => {
    const notice = layout.indexOf('class="avis-app');
    expect(notice).toBeGreaterThan(-1);
    expect(notice).toBeLessThan(layout.indexOf('<header class="site"'));
    expect(layout).not.toMatch(/<aside[^>]*avis-app/);
    expect(layout).toMatch(/class="avis-app vide"/);
  });

  it('is hidden by a class, not by a selector older browsers lack', () => {
    expect(css).toMatch(/\.avis-app\.vide\s*\{/);
    expect(css).not.toMatch(/\.avis-app:has\(/);
  });

  it('keeps focused controls clear of it', () => {
    expect(css).toMatch(/\.avis-visible\s*\{[^}]*scroll-padding-bottom/);
  });
});

describe('a closed offer on a page left open', () => {
  it('comes back on the same page once the quiet hour is over', () => {
    const { worker, button, status, runTimers } = setup();
    worker.onNeedRefresh();
    button('fermer').click();

    clock += QUIET_MS - 1;
    runTimers();
    expect(status()).toBe('');

    clock += 1;
    runTimers();
    expect(status()).toContain('nouvelle version');
    expect(button('maj').hidden).toBe(false);
  });

  it('announces, after the quiet hour, a version that arrived during it', () => {
    sessionStorage.setItem(DISMISSED_KEY, String(clock));
    const { worker, status, runTimers } = setup();
    clock += 1000;
    worker.onNeedRefresh();
    expect(status()).toBe('');

    clock += QUIET_MS - 1000;
    runTimers();
    expect(status()).toContain('nouvelle version');
  });

  it('does not offer an update that another tab has already let in', () => {
    const { worker, button, status, runTimers } = setup();
    worker.onNeedRefresh();
    button('fermer').click();
    worker.onNeedReload();
    button('fermer').click();

    clock += QUIET_MS;
    runTimers();
    expect(status()).toBe('');
  });

  it('does not write over another message when the hour ends', () => {
    const { worker, button, status, runTimers } = setup();
    worker.onNeedRefresh();
    button('fermer').click();
    worker.onNeedReload();

    clock += QUIET_MS;
    runTimers();
    expect(status()).toContain('autre onglet');
  });

  it('stays quiet when the reader closed the offer again in the meantime', () => {
    const { worker, button, status, runTimers } = setup();
    worker.onNeedRefresh();
    button('fermer').click();
    clock += QUIET_MS / 2;
    sessionStorage.setItem(DISMISSED_KEY, String(clock)); // closed on another page of the tab

    clock += QUIET_MS / 2;
    runTimers();
    expect(status()).toBe('');
  });
});

describe('a clock that moved back', () => {
  it('does not keep the offer quiet for longer than the hour', () => {
    // The offer was closed while the device clock was a day ahead.
    sessionStorage.setItem(DISMISSED_KEY, String(clock + 24 * QUIET_MS));
    const { worker, status } = setup();
    worker.onNeedRefresh();
    expect(status()).toContain('nouvelle version');
  });
});

describe('room for a notice that changes size', () => {
  const height = (value: number, notice: HTMLElement): void => {
    Object.defineProperty(notice, 'offsetHeight', { configurable: true, value });
  };
  const reserved = (): string => document.documentElement.style.getPropertyValue('--avis-hauteur');

  it('measures again when the notice wraps onto more lines', () => {
    const { notice, worker, resize } = setup();
    height(80, notice);
    worker.onNeedRefresh();
    expect(reserved()).toBe('80px');

    height(172, notice); // the phone was turned: the buttons moved under the text
    resize();
    expect(reserved()).toBe('172px');
  });

  it('reserves nothing for a notice that is closed', () => {
    const { notice, worker, button, resize } = setup();
    height(80, notice);
    worker.onNeedRefresh();
    button('fermer').click();
    height(1, notice);
    resize();
    expect(reserved()).toBe('80px');
    expect(document.documentElement.classList.contains('avis-visible')).toBe(false);
  });
});

describe('what the build needs', () => {
  it('names the Node version that can run the offline check', () => {
    // scripts/check-offline.mjs and astro.config.mjs load TypeScript files with plain Node.
    const manifest = JSON.parse(readFileSync(join(process.cwd(), 'package.json'), 'utf8'));
    expect(manifest.engines?.node).toBe('>=22.18.0');
  });
});
