// @vitest-environment happy-dom
// The two places outside the review page that show the reader's cards: the menu and a lesson.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PROGRESS_EVENT, wireDue } from '../src/lib/due-notice-dom';
import { mountLessonRevision } from '../src/lib/lesson-revision-dom';
import { saveProgress } from '../src/lib/progress-store';
import { newProgress, review, type Progress } from '../src/lib/srs';

const now = new Date('2026-12-10T10:00:00Z');
const dueYesterday = {
  ...review(newProgress(now), 'good', now),
  dueAt: new Date(now.getTime() - 86_400_000).toISOString(),
};
const dueLater = { ...dueYesterday, dueAt: new Date(now.getTime() + 9 * 86_400_000).toISOString() };

// The menu reads the real clock, so the clock is held at the date of the saved cards.
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now });
  localStorage.clear();
  document.body.innerHTML = '';
});

afterEach(() => {
  vi.useRealTimers();
});

describe('the count in the menu', () => {
  const MENU = `<nav><a href="/revision/">Révision
    <span class="a-revoir" hidden><span class="nombre"></span><span class="sr-only"></span></span>
  </a></nav>`;
  const mark = (): HTMLElement => document.querySelector<HTMLElement>('.a-revoir')!;

  it('stays hidden when nothing is due', () => {
    document.body.innerHTML = MENU;
    saveProgress(localStorage, { 'l/a': dueLater });
    wireDue(document, localStorage);
    expect(mark().hidden).toBe(true);
  });

  it('shows the number of due cards, with words for a screen reader', () => {
    document.body.innerHTML = MENU;
    saveProgress(localStorage, { 'l/a': dueYesterday, 'l/b': dueYesterday, 'l/c': dueLater });
    wireDue(document, localStorage);
    expect(mark().hidden).toBe(false);
    expect(mark().querySelector('.nombre')?.textContent).toBe('2');
    expect(mark().querySelector('.sr-only')?.textContent).toBe(' cartes à revoir');
  });

  it('follows the progress when the review page says it changed', () => {
    document.body.innerHTML = MENU;
    saveProgress(localStorage, { 'l/a': dueYesterday });
    wireDue(document, localStorage);
    expect(mark().querySelector('.sr-only')?.textContent).toBe(' carte à revoir');
    saveProgress(localStorage, { 'l/a': dueLater });
    document.dispatchEvent(new Event(PROGRESS_EVENT));
    expect(mark().hidden).toBe(true);
  });
});

describe('the review block of a lesson', () => {
  const cards = [
    { id: 'l/a', tracks: ['all'] },
    { id: 'l/b', tracks: ['all'] },
    { id: 'l/c', tracks: ['infirmier'] },
  ];
  const BLOCK = `<select id="filiere"><option value=""></option><option value="medecine"></option></select>
    <section class="reviser">
      <p class="suivi">3 cartes de révision.</p>
      <script type="application/json" class="cartes">${JSON.stringify(cards)}</script>
      <p><a class="btn" href="/revision/?lecon=l">Réviser les cartes de cette leçon</a></p>
    </section>`;

  function mount(progress: Progress): { status: () => string; link: () => string; select: HTMLSelectElement } {
    document.body.innerHTML = BLOCK;
    saveProgress(localStorage, progress);
    const select = document.querySelector<HTMLSelectElement>('#filiere')!;
    const root = document.querySelector<HTMLElement>('.reviser')!;
    mountLessonRevision(root, localStorage, select, () => now);
    return {
      status: () => root.querySelector('.suivi')?.textContent ?? '',
      link: () => root.querySelector('a')?.textContent ?? '',
      select,
    };
  }

  it('invites a reader who has not started to begin', () => {
    const { status, link } = mount({});
    expect(status()).toBe('3 cartes de révision, aucune commencée.');
    expect(link()).toBe('Commencer les cartes de cette leçon');
  });

  it('says how many cards are started and due', () => {
    const { status, link } = mount({ 'l/a': dueYesterday, 'l/b': dueLater });
    expect(status()).toBe('3 cartes de révision : 2 commencées, 0 maîtrisée, 1 à revoir maintenant.');
    expect(link()).toBe('Réviser les cartes de cette leçon');
  });

  it('offers to continue when started cards are not due', () => {
    expect(mount({ 'l/a': dueLater }).link()).toBe('Continuer les cartes de cette leçon');
  });

  it('counts for the saved track from the start', () => {
    localStorage.setItem('filiere', 'medecine');
    expect(mount({}).status()).toBe('2 cartes de révision, aucune commencée.');
  });

  it('says so and offers no link when the track has no card in the lesson', () => {
    document.body.innerHTML = BLOCK.replaceAll('"all"', '"infirmier"');
    localStorage.setItem('filiere', 'medecine');
    const root = document.querySelector<HTMLElement>('.reviser')!;
    mountLessonRevision(root, localStorage, null, () => now);
    expect(root.querySelector('.suivi')?.textContent).toBe(
      "Cette leçon n'a pas de carte de révision pour votre filière.",
    );
    expect(root.querySelector<HTMLElement>('a')?.hidden).toBe(true);
  });

  it('counts every track when the saved track is no longer offered', () => {
    localStorage.setItem('filiere', 'ancienne');
    expect(mount({}).status()).toBe('3 cartes de révision, aucune commencée.');
  });

  it('counts for the chosen track when it changes', () => {
    const { status, select } = mount({});
    select.value = 'medecine';
    select.dispatchEvent(new Event('change'));
    expect(status()).toBe('2 cartes de révision, aucune commencée.');
  });
});
