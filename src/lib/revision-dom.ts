// Runs the revision page in the browser: shows one card at a time, records the
// answer, saves progress on the device.
import { forgetLastAccount, LINKED_KEY, type Account } from './account-dom';
import { linkProblem, linkReturn } from './social';
import { PROGRESS_EVENT } from './due-notice-dom';
import { buildExamQueue, daysUntil, MODE_KEY, planLabel, type ExamQueue } from './exam';
import { mountExamPanel } from './exam-dom';
import { cardCountLabel, formatDelay } from './format';
import {
  clearProgress,
  exportProgress,
  importProgress,
  loadProgress,
  saveProgress,
} from './progress-store';
import { summarize, summarizeByLesson, summaryLabel, visibleTo } from './progress-summary';
import { buildQueue, type DeckCard, type Mode, type Queue } from './queue';
import { newProgress, previewDueDates, RATINGS, review, type Progress, type Rating } from './srs';

const TRACK_KEY = 'filiere';
const TIER_LABELS: Record<number, string> = {
  1: 'Fondamentaux',
  2: 'Classes et prototypes',
  3: 'Pièges cliniques et populations',
};
const dateTime = new Intl.DateTimeFormat('fr-FR', { dateStyle: 'full', timeStyle: 'short' });

function readSetting(key: string): string {
  try {
    return localStorage.getItem(key) ?? '';
  } catch {
    return '';
  }
}

function writeSetting(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Storage is blocked: the choice holds for this page view only.
  }
}

function readDeck(root: ParentNode): DeckCard[] {
  const text = root.querySelector('#deck')?.textContent ?? '[]';
  const data: unknown = JSON.parse(text);
  return Array.isArray(data) ? (data as DeckCard[]) : [];
}

/**
 * Runs `change`, then scrolls by what `box` moved, so that a reader who is on it stays on it.
 * Done here because some browsers, Safari for one, do not hold the page when a block above
 * changes height. The reader is taken to be on `box` when it is on screen, the top of `above`
 * is not, and either `box` starts in the upper half of the screen or the reader was `sent` to it
 * or last clicked in it. Otherwise nothing scrolls.
 */
export function holdInPlace(
  box: HTMLElement | null,
  above: HTMLElement | null,
  change: () => void,
  sent = false,
): void {
  const before = box?.getBoundingClientRect();
  const onBox =
    before !== undefined &&
    before.top < (sent ? window.innerHeight : window.innerHeight / 2) &&
    before.bottom > 0 &&
    (above?.getBoundingClientRect().top ?? 0) < 0;
  change();
  if (!box || !onBox) return;
  const moved = box.getBoundingClientRect().top - before.top;
  if (moved !== 0) window.scrollBy({ top: moved, behavior: 'instant' });
}

export function mountRevision(root: HTMLElement): void {
  const find = <T extends HTMLElement>(selector: string): T | null => root.querySelector<T>(selector);
  const deck = readDeck(root);
  const base = root.dataset.base ?? '/';
  const trackSelect = document.querySelector<HTMLSelectElement>('#filiere');
  const modeSelect = find<HTMLSelectElement>('[name="mode"]');
  const lessonSelect = find<HTMLSelectElement>('[name="lecon"]');
  const cardBox = find('.carte');
  const emptyBox = find('.vide');
  const status = find('.etat');

  let progress: Progress = loadProgress(localStorage);
  let current: DeckCard | null = null;
  // The optional account, once its code is loaded (see loadAccount).
  let account: Account | null = null;
  // The reader was brought to the account section, or their last click was in it.
  let onAccount = false;
  let revealed = false;

  const examBox = find('.partiel');
  const dateOnly = new Intl.DateTimeFormat('fr-FR', { dateStyle: 'long' });

  /** What the mode menu says: the two modes of the queue, or the exam plan. */
  const choice = (): Mode | 'exam' => {
    const value = modeSelect?.value;
    return value === 'free' || value === 'exam' ? value : 'guided';
  };
  const mode = (): Mode => (choice() === 'free' ? 'free' : 'guided');
  const track = (): string => trackSelect?.value ?? '';
  const lesson = (): string => lessonSelect?.value ?? '';
  const exam = examBox ? mountExamPanel(examBox, localStorage, () => next()) : null;

  /** The exam session when a plan is set and its day has not passed; otherwise the usual one. */
  function queue(): Queue | ExamQueue {
    const now = new Date();
    const plan = choice() === 'exam' ? (exam?.current() ?? null) : null;
    if (plan && daysUntil(plan, now) >= 0) {
      return buildExamQueue(deck, progress, { track: track(), plan, now });
    }
    // The lesson menu is hidden in exam mode: it must not narrow the session unseen.
    const only = choice() === 'exam' ? '' : lesson();
    return buildQueue(deck, progress, { track: track(), lesson: only, mode: mode(), now });
  }

  /** Shows the exam form in its mode only, with the line that says where the plan stands. */
  function showExam(q: Queue | ExamQueue): void {
    const on = choice() === 'exam';
    if (examBox) examBox.hidden = !on;
    const lessonPicker = lessonSelect?.closest<HTMLElement>('.picker');
    if (lessonPicker) lessonPicker.hidden = on;
    const line = find('.partiel .point');
    if (!on || !line) return;
    const plan = exam?.current() ?? null;
    if (plan === null) {
      line.textContent = 'Cochez les leçons de votre partiel et donnez sa date.';
    } else if ('daysLeft' in q) {
      // Counted as the session counts: a lesson with no card for this track, removed from the
      // site or hidden as a draft is left out.
      const known = plan.lessons.filter((slug) =>
        deck.some((card) => card.lesson === slug && visibleTo(card, track())),
      );
      line.textContent = planLabel(q, known.length);
    } else {
      const day = new Date(`${plan.date}T12:00:00`);
      line.textContent = `Votre partiel du ${dateOnly.format(day)} est passé : le parcours guidé a repris. Donnez une nouvelle date ou supprimez ce partiel.`;
    }
  }

  function say(message: string): void {
    if (status) status.textContent = message;
  }

  function showCounts(q: Queue | ExamQueue): void {
    const set = (name: string, value: number): void => {
      const target = find(`[data-count="${name}"]`);
      if (target) target.textContent = String(value);
    };
    set('due', q.due.length + ('last' in q ? q.last.length : 0));
    set('fresh', q.fresh.length);
    set('locked', q.locked);
    set('waiting', q.waiting);
  }

  function cell(text: string, tag: 'td' | 'th' = 'td'): HTMLTableCellElement {
    const item = document.createElement(tag);
    item.textContent = text;
    return item;
  }

  /** The reader's standing: one sentence for the track, then one line per lesson. */
  function showSummary(): void {
    const now = new Date();
    const total = find('.bilan .resume');
    if (total) total.textContent = summaryLabel(summarize(deck, progress, track(), now));
    find('.bilan tbody')?.replaceChildren(
      ...summarizeByLesson(deck, progress, track(), now).map((line) => {
        const row = document.createElement('tr');
        const head = cell('', 'th');
        head.scope = 'row';
        const link = document.createElement('a');
        link.href = `${base}revision/?lecon=${encodeURIComponent(line.lesson)}`;
        link.textContent = line.lessonTitle;
        head.append(link);
        row.append(
          head,
          cell(`${line.started} sur ${line.total}`),
          cell(String(line.mastered)),
          cell(String(line.due)),
        );
        return row;
      }),
    );
  }

  function showEmpty(q: Queue | ExamQueue): void {
    if (cardBox) cardBox.hidden = true;
    if (!emptyBox) return;
    emptyBox.hidden = false;
    const text = emptyBox.querySelector('p');
    if (!text) return;
    // In exam mode the lesson menu does not apply and no level is locked.
    const inExam = 'daysLeft' in q;
    const scope = inExam || lesson() === '' ? '' : ' dans cette leçon';
    if (deck.length === 0) {
      text.textContent = "Aucune carte n'est encore publiée.";
    } else {
      // Both reasons can hold at once: new cards held back, and a started card due later.
      const held = q.locked > 0 || q.waiting > 0;
      const reason = inExam
        ? ' De nouvelles cartes arriveront demain.'
        : ' De nouvelles cartes arriveront demain ou quand le niveau précédent sera maîtrisé.';
      const fresh = held ? reason : '';
      const later = q.nextDue
        ? ` Prochaine carte à revoir : ${dateTime.format(new Date(q.nextDue))}.`
        : '';
      text.textContent = `Rien à réviser pour l'instant${scope}.${fresh}${later}`;
    }
  }

  function showCard(card: DeckCard, takeFocus: boolean): void {
    if (emptyBox) emptyBox.hidden = true;
    if (!cardBox) return;
    cardBox.hidden = false;
    const write = (selector: string, text: string): void => {
      const target = cardBox.querySelector(selector);
      if (target) target.textContent = text;
    };
    write('.niveau', `${TIER_LABELS[card.tier] ?? ''} · ${progress[card.id] ? 'révision' : 'nouvelle carte'}`);
    write('.recto', card.front);
    write('.verso', card.back);

    const lesson = cardBox.querySelector<HTMLAnchorElement>('.lecon');
    if (lesson) {
      lesson.textContent = card.lessonTitle;
      lesson.href = `${base}lecons/${card.lesson}/`;
    }
    const sources = cardBox.querySelector('.sources');
    sources?.replaceChildren(
      ...card.sources.map((source) => {
        const item = document.createElement('li');
        if (source.url) {
          const link = document.createElement('a');
          link.href = source.url;
          link.textContent = source.title;
          item.append(link);
        } else {
          item.textContent = source.title;
        }
        return item;
      }),
    );

    const now = new Date();
    const preview = previewDueDates(progress[card.id] ?? newProgress(now), now);
    for (const rating of RATINGS) {
      const delay = cardBox.querySelector(`[data-rating="${rating}"] .delai`);
      if (delay) delay.textContent = formatDelay(new Date(preview[rating]).getTime() - now.getTime());
    }
    setRevealed(false, takeFocus);
  }

  function setRevealed(value: boolean, takeFocus = true): void {
    revealed = value;
    const answer = cardBox?.querySelector<HTMLElement>('.reponse');
    const reveal = cardBox?.querySelector<HTMLElement>('.voir');
    if (answer) answer.hidden = !value;
    if (reveal) reveal.hidden = value;
    if (takeFocus) (value ? answer?.querySelector<HTMLElement>('button') : reveal)?.focus();
  }

  /** Shows the next card. `takeFocus` is false when no action of the reader asked for it. */
  function next(takeFocus = true): void {
    const q = queue();
    showCounts(q);
    showExam(q);
    showSummary();
    current = q.session[0] ?? null;
    if (current) showCard(current, takeFocus);
    else showEmpty(q);
  }

  function answer(rating: Rating): void {
    if (!current || !revealed) return;
    const now = new Date();
    const before = progress[current.id] ?? newProgress(now);
    progress = { ...progress, [current.id]: review(before, rating, now) };
    say(
      saveProgress(localStorage, progress)
        ? ''
        : "La progression n'a pas pu être enregistrée sur cet appareil.",
    );
    changed();
  }

  /** After the saved progress changed: the menu's count follows, then the next card. */
  function changed(): void {
    document.dispatchEvent(new Event(PROGRESS_EVENT));
    account?.changed();
    next();
  }

  /**
   * The account's code and its server library are loaded only for a reader who has an
   * account on this device, comes back from a sign-in link, or opens the account section.
   */
  let loading: Promise<void> | null = null;
  const back = linkReturn(window.location.hash);
  const problem = linkProblem(window.location.hash);
  function loadAccount(box: HTMLElement): Promise<void> {
    // One load, however many things ask for it: a second would wire every button twice.
    loading ??= mountAccountIn(box);
    return loading;
  }

  async function mountAccountIn(box: HTMLElement): Promise<void> {
    const demo = import.meta.env.DEV && new URLSearchParams(window.location.search).has('demo');
    const api = demo
      ? new (await import('./sync-demo')).DemoSyncClient()
      : (await import('./sync-supabase')).connectSync(box.dataset.url, box.dataset.key);
    if (api === null) return;
    const { mountAccount } = await import('./account-dom');
    account = mountAccount(box, api, {
      read: () => progress,
      ask: (question) => window.confirm(question),
      store: localStorage,
      linkProblem: problem,
      write: (merged) => {
        progress = merged;
        const shown = cardBox?.hidden ? emptyBox : cardBox;
        // All that can change a height above the account is inside: the message, the count in the
        // menu, the card.
        holdInPlace(box, shown, () => {
          if (!saveProgress(localStorage, progress)) {
            say("La progression reçue n'a pas pu être enregistrée sur cet appareil.");
          }
          document.dispatchEvent(new Event(PROGRESS_EVENT));
          // A revealed card stays; counters and summary follow. The focus is not taken: the page
          // would jump to the card while the reader is elsewhere, on the account section for one.
          if (current === null || !revealed) next(false);
          else showSummary();
        }, onAccount);
      },
    });
    if (back === null) return;
    // Back from the message. Reading the link empties the address, which sends the page to its
    // top: the section, where syncing is offered, is brought into view only after that.
    await account.ready;
    box.scrollIntoView({ behavior: 'instant' });
    onAccount = true;
  }

  /** True when the reader agreed, on this device, to sync it with an account. */
  function isLinked(): boolean {
    try {
      return localStorage.getItem(LINKED_KEY) !== null;
    } catch {
      return false;
    }
  }

  cardBox?.querySelector('.voir')?.addEventListener('click', () => setRevealed(true));
  for (const button of root.querySelectorAll<HTMLButtonElement>('[data-rating]')) {
    button.addEventListener('click', () => answer(button.dataset.rating as Rating));
  }
  document.addEventListener('keydown', (event) => {
    const target = event.target as HTMLElement | null;
    if (!current || (target && ['SELECT', 'INPUT', 'TEXTAREA'].includes(target.tagName))) return;
    const index = ['1', '2', '3', '4'].indexOf(event.key);
    if (revealed && index >= 0) answer(RATINGS[index]!);
  });

  if (modeSelect) {
    const saved = readSetting(MODE_KEY);
    modeSelect.value = saved === 'free' || saved === 'exam' ? saved : 'guided';
    modeSelect.addEventListener('change', () => {
      writeSetting(MODE_KEY, modeSelect.value);
      next();
    });
  }
  if (trackSelect) {
    trackSelect.value = readSetting(TRACK_KEY);
    trackSelect.addEventListener('change', () => next());
  }
  if (lessonSelect) {
    // A lesson page links here with its own slug: the session then holds that lesson only.
    const asked = new URLSearchParams(window.location.search).get('lecon') ?? '';
    // An address without a lesson matches the first option, whose value is empty: it asks for nothing.
    const found = asked !== '' && [...lessonSelect.options].some((option) => option.value === asked);
    // Every lesson otherwise, even where the browser puts back the choice of the last visit.
    lessonSelect.value = found ? asked : '';
    // The link asks for one lesson: the exam plan steps aside for this visit, and stays saved.
    if (found && modeSelect?.value === 'exam') modeSelect.value = 'guided';
    lessonSelect.addEventListener('change', () => next());
  }

  find('.exporter')?.addEventListener('click', () => {
    const blob = new Blob([exportProgress(progress, new Date())], { type: 'application/json' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = 'progression-pharmacologie.json';
    link.click();
    URL.revokeObjectURL(link.href);
  });

  find<HTMLInputElement>('.importer')?.addEventListener('change', async (event) => {
    const input = event.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    try {
      progress = importProgress(await file.text());
      saveProgress(localStorage, progress);
      say(`Progression importée : ${cardCountLabel(Object.keys(progress).length)}.`);
      changed();
    } catch {
      say("Ce fichier n'est pas un export de progression de ce site.");
    }
    input.value = '';
  });

  find('.effacer')?.addEventListener('click', () => {
    const question = account
      ? 'Effacer toute la progression enregistrée sur cet appareil et, si cet appareil est synchronisé, sur votre compte ?'
      : 'Effacer toute la progression enregistrée sur cet appareil ?';
    if (!window.confirm(question)) return;
    // The server may take a few seconds to answer.
    if (account) say('Effacement en cours…');
    // The server's copy goes first, or the next sync would bring the cards back.
    void (account?.erase() ?? Promise.resolve(true)).then((erased) => {
      if (!erased) {
        return say(
          "Le serveur n'a pas confirmé l'effacement : vos cartes restent sur cet appareil. Réessayez une fois la connexion revenue, ou choisissez d'abord « Ne plus synchroniser cet appareil » pour n'effacer que lui.",
        );
      }
      clearProgress(localStorage);
      progress = {};
      forgetLastAccount(localStorage);
      say('Progression effacée.');
      changed();
    });
  });

  const accountBox = find('.compte');
  const params = new URLSearchParams(window.location.search);
  const demoAsked = import.meta.env.DEV && params.has('demo');
  if (accountBox && ((accountBox.dataset.url && accountBox.dataset.key) || demoAsked)) {
    accountBox.hidden = false;
    // From the start: the reader may click there while the account's code is still loading.
    document.addEventListener('click', (event) => {
      onAccount = event.composedPath().includes(accountBox);
    });
    const open = accountBox.querySelector('details');
    open?.addEventListener('toggle', () => void loadAccount(accountBox), { once: true });
    // A session opened on the duels page alone loads nothing here: syncing is switched on by the reader.
    if (isLinked() || back !== null) void loadAccount(accountBox);
    if (back !== null && open) open.open = true;
  }

  next();
}
