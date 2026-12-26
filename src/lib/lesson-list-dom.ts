// The search box and the two filters of the lessons page. Without script, the page is the full list by theme.
import { lessonsUsing, matchesAll, queryReadings, searchesText } from './lesson-search';
import type { WordIndex } from './lesson-text';
import { searchable } from './parcours';

const TYPING_PAUSE_MS = 150;
const SHOWN_IN_TEXT = 12;

function count(lessons: number): string {
  return `${lessons === 0 ? 'Aucune' : lessons} ${lessons > 1 ? 'leçons' : 'leçon'}`;
}

/** `found` lessons are about the subject, `using` more name it in their text. */
function sentence(found: number, using: number): string {
  if (using === 0) return `${count(found)} sur ce sujet.`;
  const most = using > SHOWN_IN_TEXT ? ` Voici les ${SHOWN_IN_TEXT} qui en parlent le plus.` : '';
  if (found === 0) return `${count(using)} ${using > 1 ? 'en parlent' : 'en parle'}.${most}`;
  return `${count(found)} sur ce sujet, et ${using} ${using > 1 ? 'autres qui en parlent' : 'autre qui en parle'}.${most}`;
}

/** After Back or a reload, the browser puts the page back where it was. */
function isReturn(): boolean {
  const [visit] = performance.getEntriesByType('navigation') as PerformanceNavigationTiming[];
  return visit !== undefined && visit.type !== 'navigate';
}

export interface LessonListHooks {
  /** Which lessons use which words; asked for once, at the first search. */
  loadIndex: () => Promise<WordIndex>;
}

export function mountLessonList(root: HTMLElement, { loadIndex }: LessonListHooks): void {
  const find = <T extends HTMLElement = HTMLElement>(selector: string): T => {
    const element = root.querySelector<T>(selector);
    if (!element) throw new Error(`The lessons page has no ${selector}`);
    return element;
  };
  const form = find<HTMLFormElement>('form.recherche');
  const query = find<HTMLInputElement>('input[name="q"]');
  const theme = find<HTMLSelectElement>('select[name="theme"]');
  const track = find<HTMLSelectElement>('select[name="programme"]');
  const status = find('.resultat');
  const inText = find('.dans-le-texte');
  const inTextList = find('.dans-le-texte ul');
  const inTextTitle = find('.dans-le-texte h2');
  const groups = [...root.querySelectorAll<HTMLElement>('section.theme')].map((section) => ({
    section,
    lessons: [...section.querySelectorAll<HTMLElement>('li[data-slug]')].map((item) => ({
      item,
      slug: item.dataset.slug ?? '',
      tracks: (item.dataset.programmes ?? '').split(' '),
      link: item.querySelector('a'),
      text: searchable(`${item.querySelector('a')?.textContent} ${item.querySelector('p')?.textContent}`),
    })),
  }));

  let index: WordIndex | null = null;
  let asked: Promise<void> | null = null;
  let failed = false;
  let shownAddress = '';

  function askIndex(): void {
    if (asked) return;
    failed = false;
    asked = loadIndex().then(
      (loaded) => {
        index = loaded;
        failed = false;
        apply();
      },
      () => {
        // Offline, or a failed download: titles are still searched, and the next search asks again.
        asked = null;
        failed = true;
        apply();
      },
    );
  }

  /** Shows the lessons that match, and says how many. */
  function apply(): void {
    const readings = queryReadings(query.value);
    const searching = readings.some((terms) => terms.length > 0);
    const inTexts = readings.some(searchesText);
    const allowed = groups
      .filter(({ section }) => theme.value === '' || section.id === theme.value)
      .flatMap(({ lessons }) => lessons)
      .filter(({ tracks }) => track.value === '' || tracks.includes(track.value));
    const shown = new Set(allowed.filter(({ text }) => readings.some((terms) => matchesAll(text, terms))));
    for (const { section, lessons } of groups) {
      for (const lesson of lessons) lesson.item.hidden = !shown.has(lesson);
      section.hidden = !lessons.some((lesson) => shown.has(lesson));
    }

    const others = new Map(allowed.filter((lesson) => !shown.has(lesson)).map((lesson) => [lesson.slug, lesson]));
    const loaded = index;
    const slugs = loaded && inTexts ? readings.flatMap((terms) => lessonsUsing(loaded, terms)) : [];
    const using = [...new Set(slugs)].flatMap((slug) => others.get(slug) ?? []);
    inTextList.replaceChildren(
      ...using.slice(0, SHOWN_IN_TEXT).map(({ link }) => {
        const line = document.createElement('li');
        const copy = document.createElement('a');
        copy.href = link?.getAttribute('href') ?? '';
        copy.textContent = link?.textContent ?? '';
        line.append(copy);
        return line;
      }),
    );
    inText.hidden = using.length === 0;
    const waiting = inTexts && index === null && !failed;
    status.textContent = waiting ? 'Recherche en cours…' : summary(shown.size, using.length, searching);
    inTextTitle.textContent = shown.size > 0 ? "D'autres leçons en parlent" : 'Les leçons qui en parlent';
  }

  function summary(found: number, using: number, searching: boolean): string {
    if (!searching) return `${count(found)}.`;
    const missing = failed
      ? " Le texte des leçons n'a pas pu être cherché : seuls les titres et les résumés l'ont été."
      : '';
    return `${sentence(found, using)}${missing}`;
  }

  /**
   * The address keeps the search, so that Back from a lesson finds it again. After a "#": the
   * browser never sends that part, so what is typed stays on the device.
   */
  function keepAddress(): void {
    const params = new URLSearchParams();
    if (query.value.trim()) params.set('q', query.value.trim());
    if (theme.value) params.set('theme', theme.value);
    if (track.value) params.set('programme', track.value);
    try {
      history.replaceState(
        history.state,
        '',
        `${location.pathname}${location.search}${params.toString() && `#${params}`}`,
      );
      shownAddress = location.hash;
    } catch {
      // Some browsers limit how often the address may change; the search itself still works.
    }
  }

  function update(): void {
    if (queryReadings(query.value).some(searchesText)) askIndex();
    apply();
    keepAddress();
  }

  let pause: ReturnType<typeof setTimeout> | undefined;
  query.addEventListener('input', () => {
    clearTimeout(pause);
    pause = setTimeout(update, TYPING_PAUSE_MS);
  });
  for (const select of [theme, track]) select.addEventListener('change', update);
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    clearTimeout(pause);
    update();
  });
  form.addEventListener('reset', () => {
    clearTimeout(pause);
    // The fields are emptied just after this event.
    setTimeout(update);
  });

  function readAddress(): void {
    shownAddress = location.hash;
    const params = new URLSearchParams(location.hash.slice(1));
    const choose = (select: HTMLSelectElement, value: string | null): void => {
      select.value = [...select.options].some((option) => option.value === value) ? (value ?? '') : '';
    };
    query.value = params.get('q') ?? '';
    choose(theme, params.get('theme'));
    choose(track, params.get('programme'));
    if (queryReadings(query.value).some(searchesText)) askIndex();
    apply();
  }
  window.addEventListener('hashchange', () => {
    // Only a search the reader opened: not the one this page wrote, nor a link inside the page.
    const opened = new URLSearchParams(location.hash.slice(1));
    const isSearch = location.hash === '' || ['q', 'theme', 'programme'].some((name) => opened.has(name));
    if (!isSearch) keepAddress();
    else if (location.hash !== shownAddress) readAddress();
  });
  form.hidden = false;
  readAddress();
  // Coming from the search of the home page or from a lesson's theme: the answer is below the fold of a phone.
  if (location.hash.includes('=') && !isReturn()) form.scrollIntoView();
}
