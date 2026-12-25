// The page of shared parcours: reads the link and shows the parcours, or helps to build one.
import { daysUntil, loadPlan, MODE_KEY, readPlan, savePlan } from './exam';
import {
  LONG_LINK,
  moveLesson,
  readParcours,
  searchable,
  writeParcours,
  type Parcours,
  type ReadParcours,
} from './parcours';
import { sameScreen, savedScreen, saveScreen, type PageHistory, type Screen } from './parcours-history';
import type { KeyValueStore } from './progress-store';

export interface ParcoursHooks {
  store: KeyValueStore;
  /** Asks the reader to confirm; true when they agree. */
  ask: (question: string) => boolean;
  /** Opens another page of the site. */
  go: (address: string) => void;
  copy: (text: string) => Promise<void>;
  now?: () => Date;
  /** The browser's own history, unless a test gives another. */
  history?: PageHistory;
}

/** Milliseconds without a key before typed text is kept. */
const TYPING_PAUSE = 300;
const EMPTY: Parcours = { name: '', lessons: [], date: null };

function isEmpty({ name, lessons, date }: Parcours): boolean {
  return name === '' && lessons.length === 0 && date === null;
}

function count(n: number): string {
  return `${n} ${n > 1 ? 'leçons' : 'leçon'}`;
}

export function mountParcours(root: HTMLElement, hooks: ParcoursHooks): void {
  const find = <T extends HTMLElement>(selector: string): T => root.querySelector<T>(selector)!;
  const now = hooks.now ?? ((): Date => new Date());
  const history = hooks.history ?? window.history;
  const base = root.dataset.base ?? '/';
  const view = find('[data-vue="lire"]');
  const builder = find('[data-vue="composer"]');
  const boxes = [...builder.querySelectorAll<HTMLInputElement>('input[name="lecons"]')];
  const titles = new Map(boxes.map((box) => [box.value, box.dataset.title ?? box.value]));
  const known = new Set(titles.keys());
  const nameInput = find<HTMLInputElement>('input[name="nom"]');
  const dateInput = find<HTMLInputElement>('input[name="date"]');
  const linkInput = find<HTMLInputElement>('input[name="lien"]');
  const planDate = find<HTMLInputElement>('input[name="date-partiel"]');

  /** The parcours of the address, when there is one. */
  let read: ReadParcours | null = null;
  /** What the page shows now. */
  let screen: Screen = { kind: 'lire', hash: '' };
  /** The compositions of this visit as they last stood: several history entries can share one. */
  const works = new Map<number, Parcours>();
  /** The order of the lessons being chosen; the boxes only say which. */
  let chosen: string[] = [];
  let typing: number | undefined;

  const write = (selector: string, text: string): void => {
    find(selector).textContent = text;
  };
  const say = (text: string): void => write('.etat-parcours', text);

  function draft(): Parcours {
    return { name: nameInput.value, lessons: chosen, date: dateInput.value || null };
  }

  /** Everything that follows from the choice: the list in order, and the link. */
  function refresh(): void {
    if (screen.kind === 'composer') works.set(screen.work, draft());
    for (const box of boxes) box.checked = chosen.includes(box.value);
    write(
      '.nombre-choisi',
      chosen.length === 0 ? 'Aucune leçon choisie.' : `${count(chosen.length)} dans ce parcours.`,
    );
    find('.choisies').replaceChildren(...chosen.map(line));
    find('.lien').hidden = chosen.length === 0;
    if (chosen.length === 0) return;
    const link = new URL(window.location.href);
    link.search = '';
    link.hash = writeParcours(draft());
    linkInput.value = link.href;
    find<HTMLAnchorElement>('.apercu-lien').href = link.href;
    find('.lien-long').hidden = link.href.length <= LONG_LINK;
  }

  /** After a change the reader made: the page follows, and a reload would give it back. */
  function changed(): void {
    refresh();
    keep();
  }

  function keep(): void {
    saveScreen(history, screen.kind === 'composer' ? { ...screen, draft: draft() } : screen);
  }

  function line(slug: string, index: number): HTMLLIElement {
    const title = titles.get(slug) ?? slug;
    const item = document.createElement('li');
    const label = document.createElement('span');
    label.textContent = title;
    const actions = document.createElement('span');
    actions.className = 'choices';
    const button = (action: string, sign: string, name: string, off: boolean, run: () => void): void => {
      const made = document.createElement('button');
      made.type = 'button';
      made.dataset.action = action;
      made.textContent = sign;
      made.setAttribute('aria-label', `${name} : ${title}`);
      made.disabled = off;
      made.addEventListener('click', run);
      actions.append(made);
    };
    button('monter', '↑', 'Monter', index === 0, () => move(slug, -1));
    button('descendre', '↓', 'Descendre', index === chosen.length - 1, () => move(slug, 1));
    button('retirer', '✕', 'Retirer', false, () => remove(slug));
    item.append(label, actions);
    return item;
  }

  function move(slug: string, step: -1 | 1): void {
    chosen = moveLesson(chosen, slug, step);
    changed();
    const place = chosen.indexOf(slug);
    // The list was drawn again: the focus goes back to the same button, or its neighbour at an end.
    const row = find('.choisies').children[place];
    const [same, other] = step < 0 ? ['monter', 'descendre'] : ['descendre', 'monter'];
    const target = row?.querySelector<HTMLButtonElement>(`[data-action="${same}"]:not(:disabled)`);
    (target ?? row?.querySelector<HTMLButtonElement>(`[data-action="${other}"]`))?.focus();
    say(`${titles.get(slug)} : position ${place + 1} sur ${chosen.length}.`);
  }

  function remove(slug: string): void {
    const place = chosen.indexOf(slug);
    chosen = chosen.filter((other) => other !== slug);
    changed();
    const rows = find('.choisies').children;
    const next = rows[Math.min(place, rows.length - 1)];
    (next?.querySelector<HTMLElement>('[data-action="retirer"]') ?? find('.titre-choisies')).focus();
    say(`${titles.get(slug)} : leçon retirée.`);
  }

  function filter(): void {
    const words = searchable(find<HTMLInputElement>('input[name="filtre"]').value).split(' ').filter(Boolean);
    let shown = 0;
    for (const box of boxes) {
      const title = searchable(titles.get(box.value) ?? '');
      const match = words.every((word) => title.includes(word));
      const item = box.closest<HTMLElement>('li');
      if (item) item.hidden = !match;
      if (match) shown += 1;
    }
    write(
      '.nombre-filtre',
      words.length === 0
        ? ''
        : shown === 0
          ? 'Aucune leçon ne correspond.'
          : `${count(shown)} affichée${shown > 1 ? 's' : ''}.`,
    );
  }

  function showBuilder(from: Parcours): void {
    view.hidden = true;
    builder.hidden = false;
    nameInput.value = from.name;
    dateInput.value = from.date ?? '';
    chosen = from.lessons.filter((slug) => known.has(slug));
    refresh();
  }

  function showParcours(parcours: ReadParcours): void {
    builder.hidden = true;
    view.hidden = false;
    write('.nom', parcours.name || 'Parcours sans nom');
    write('.contenu', `${count(parcours.lessons.length)}, dans l'ordre choisi par l'auteur du lien.`);
    const { missing } = parcours;
    find('.manquantes').hidden = missing === 0;
    write(
      '.manquantes',
      `${count(missing)} de ce parcours ${missing > 1 ? 'manquent' : 'manque'} ici : le lien a pu être coupé en route, ou le site ne propose pas ${missing > 1 ? 'ces leçons' : 'cette leçon'}. Demandez à l'auteur de vérifier son lien.`,
    );
    find('.lecons-parcours').replaceChildren(
      ...parcours.lessons.map((slug) => {
        const item = document.createElement('li');
        const link = document.createElement('a');
        link.href = `${base}lecons/${slug}/`;
        link.textContent = titles.get(slug) ?? slug;
        item.append(link);
        return item;
      }),
    );
    const { date, lessons } = parcours;
    const past = date !== null && daysUntil({ lessons, date }, now()) < 0;
    planDate.value = past ? '' : (date ?? '');
    write('.message-partiel', past ? 'La date de ce parcours est passée : donnez celle de votre partiel.' : '');
  }

  function prepare(): void {
    if (read === null) return;
    const message = (text: string): void => write('.message-partiel', text);
    const plan = readPlan({ lessons: read.lessons, date: planDate.value });
    if (plan === null) return message('Donnez la date du partiel.');
    if (daysUntil(plan, now()) < 0) return message('Cette date est déjà passée.');
    const before = loadPlan(hooks.store);
    const same =
      before !== null &&
      before.date === plan.date &&
      [...before.lessons].sort().join() === [...plan.lessons].sort().join();
    if (
      before !== null &&
      !same &&
      !hooks.ask('Un partiel est déjà enregistré sur cet appareil. Le remplacer par celui-ci ?')
    ) {
      return message('Votre partiel déjà enregistré est conservé.');
    }
    const saved = savePlan(hooks.store, plan);
    try {
      if (saved) hooks.store.setItem(MODE_KEY, 'exam');
    } catch {
      return message('Le partiel est enregistré. Sur la page Révision, choisissez le mode « Je prépare un partiel ».');
    }
    if (!saved) {
      return message("Le partiel n'a pas pu être enregistré : le stockage de ce navigateur est bloqué ou plein.");
    }
    hooks.go(`${base}revision/`);
  }

  function show(next: Screen): void {
    screen = next;
    say('');
    find('.lien-perdu').hidden = !(next.kind === 'composer' && next.lost);
    read = next.kind === 'lire' ? readParcours(next.hash, known) : null;
    if (read !== null) showParcours(read);
    else if (next.kind === 'composer') showBuilder(works.get(next.work) ?? next.draft);
    keep();
  }

  function compose(from: Parcours, lost = false): void {
    show({ kind: 'composer', work: Math.random(), draft: from, lost });
  }

  /** Shows what the address asks for. */
  function start(): void {
    const { hash } = window.location;
    const asked = readParcours(hash, known);
    if (asked !== null && asked.lessons.length > 0) show({ kind: 'lire', hash });
    else compose(EMPTY, asked !== null);
  }

  function focusTitle(): void {
    find(screen.kind === 'lire' ? '.nom' : '.titre-composer').focus();
  }

  /** The address changed, by a link or by Back and Forward; one change can be told twice. */
  function arrive(): void {
    const { hash } = window.location;
    const saved = savedScreen(history);
    if (saved === null && hash !== '' && readParcours(hash, known) === null) {
      // "Aller au contenu" changes the address, not the page.
      return keep();
    }
    // Two entries can share a composition: this one may hold it as it was before the last changes.
    if (saved !== null && sameScreen(saved, screen)) return keep();
    if (saved === null) start();
    else show(saved);
    focusTitle();
  }

  for (const box of boxes) {
    box.addEventListener('change', () => {
      chosen = box.checked ? [...chosen, box.value] : chosen.filter((slug) => slug !== box.value);
      changed();
    });
  }
  for (const input of [nameInput, dateInput]) {
    input.addEventListener('input', () => {
      refresh();
      // Once typing pauses, not at every key: browsers limit the writes to the history.
      window.clearTimeout(typing);
      typing = window.setTimeout(keep, TYPING_PAUSE);
    });
    input.addEventListener('change', keep);
  }
  find('input[name="filtre"]').addEventListener('input', filter);
  // Enter in a field must not send the form, which would reload the page and lose the choice.
  find('.composer-formulaire').addEventListener('submit', (event) => event.preventDefault());
  find('.copier').addEventListener('click', () => {
    hooks.copy(linkInput.value).then(
      () => say('Lien copié.'),
      () => {
        linkInput.focus();
        linkInput.select();
        say("Le lien n'a pas pu être copié : il est sélectionné, copiez-le avec le clavier ou le menu.");
      },
    );
  });
  find('.preparer').addEventListener('submit', (event) => {
    event.preventDefault();
    prepare();
  });
  find('.modifier').addEventListener('click', () => {
    if (read === null) return;
    const { name, lessons, date } = read;
    compose({ name, lessons, date });
    focusTitle();
  });
  find<HTMLAnchorElement>('.apercu-lien').addEventListener('click', (event) => {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    keep();
    try {
      // Done here: on an unchanged copy the address is already this one, and the browser would do nothing.
      history.pushState(null, '', linkInput.value);
    } catch {
      // Too many writes in a row for this browser: it follows the link itself.
      return;
    }
    event.preventDefault();
    start();
    focusTitle();
  });
  window.addEventListener('popstate', arrive);
  window.addEventListener('hashchange', arrive);

  // After a reload the entry still says what the page showed; a browser that puts back the typed
  // text alone must not mix it with an empty composition.
  find<HTMLInputElement>('input[name="filtre"]').value = '';
  const before = savedScreen(history);
  // A link found unusable is read again, unless something was composed since: the page may have been
  // reloaded for a new version of the site, which knows its lessons.
  const unusable =
    before?.kind === 'lire'
      ? !readParcours(before.hash, known)?.lessons.length
      : before?.lost === true && isEmpty(before.draft);
  if (before === null || unusable) start();
  else show(before);
}
