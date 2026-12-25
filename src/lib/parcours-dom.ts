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
import type { KeyValueStore } from './progress-store';

export interface ParcoursHooks {
  store: KeyValueStore;
  /** Asks the reader to confirm; true when they agree. */
  ask: (question: string) => boolean;
  /** Opens another page of the site. */
  go: (address: string) => void;
  copy: (text: string) => Promise<void>;
  now?: () => Date;
}

function count(n: number): string {
  return `${n} ${n > 1 ? 'leçons' : 'leçon'}`;
}

export function mountParcours(root: HTMLElement, hooks: ParcoursHooks): void {
  const find = <T extends HTMLElement>(selector: string): T => root.querySelector<T>(selector)!;
  const now = hooks.now ?? ((): Date => new Date());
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
  /** The part after the # that the page now shows, as received or as a copy being changed. */
  let shown: string | null = null;
  /** The part after the # before the last change of address. */
  let last = window.location.hash;
  /** The address the composition was left at, for the preview: going Back there gives it back. */
  let leftAt: string | null = null;
  /** The order of the lessons being chosen; the boxes only say which. */
  let chosen: string[] = [];

  const write = (selector: string, text: string): void => {
    find(selector).textContent = text;
  };
  const say = (text: string): void => write('.etat-parcours', text);

  function draft(): Parcours {
    return { name: nameInput.value, lessons: chosen, date: dateInput.value || null };
  }

  /** Everything that follows from the choice: the list in order, and the link. */
  function refresh(): void {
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
    refresh();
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
    refresh();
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
    chosen = [...from.lessons];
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

  /** Shows what the address asks for. */
  function start(): void {
    say('');
    find('.lien-perdu').hidden = true;
    shown = window.location.hash;
    read = readParcours(window.location.hash, known);
    if (read !== null && read.lessons.length > 0) return showParcours(read);
    const lost = read !== null;
    read = null;
    showBuilder(draft());
    find('.lien-perdu').hidden = !lost;
  }

  for (const box of boxes) {
    box.addEventListener('change', () => {
      chosen = box.checked ? [...chosen, box.value] : chosen.filter((slug) => slug !== box.value);
      refresh();
    });
  }
  nameInput.addEventListener('input', refresh);
  dateInput.addEventListener('input', refresh);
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
    showBuilder(read);
    find('.titre-composer').focus();
  });
  function open(): void {
    start();
    if (read !== null) find('.nom').focus();
  }
  window.addEventListener('hashchange', () => {
    const { hash } = window.location;
    const from = last;
    last = hash;
    if (builder.hidden && hash === leftAt) {
      say('');
      shown = hash;
      showBuilder(draft());
      find('.titre-composer').focus();
      return;
    }
    // "Aller au contenu" changes the address too, and Back returns from it: the page then stays as it
    // is, with the changes made to a copy.
    if (hash === shown || (hash !== '' && readParcours(hash, known) === null)) return;
    if (!builder.hidden) leftAt = from;
    open();
  });
  find<HTMLAnchorElement>('.apercu-lien').addEventListener('click', (event) => {
    if (event.ctrlKey || event.metaKey || event.shiftKey) return;
    shown = null;
    // On an unchanged copy the address is already this one: the browser would do nothing.
    if (new URL(linkInput.value).hash !== window.location.hash) return;
    event.preventDefault();
    open();
  });
  // The composition starts empty, even where the browser puts back what was typed before a reload.
  for (const input of [nameInput, dateInput, find<HTMLInputElement>('input[name="filtre"]')]) input.value = '';
  start();
}
