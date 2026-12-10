// Under a lesson: where the reader stands with the lesson's review cards.
import { TRACK_STORAGE_KEY } from '../config';
import { loadProgress, type KeyValueStore } from './progress-store';
import { summarize, summaryLabel, type CountedCard } from './progress-summary';

function readCards(root: ParentNode): CountedCard[] {
  const data: unknown = JSON.parse(root.querySelector('.cartes')?.textContent ?? '[]');
  return Array.isArray(data) ? (data as CountedCard[]) : [];
}

export function mountLessonRevision(
  root: HTMLElement,
  store: KeyValueStore,
  trackSelect: HTMLSelectElement | null,
  now: () => Date = () => new Date(),
): void {
  const cards = readCards(root);
  const status = root.querySelector('.suivi');
  const link = root.querySelector<HTMLElement>('a.btn');
  // The saved track is read here: the picker's own script may not have run yet.
  let track = '';
  try {
    track = store.getItem(TRACK_STORAGE_KEY) ?? '';
    // A saved track the picker no longer offers counts as no choice, as the picker shows it.
    const offered = trackSelect ? [...trackSelect.options].map((option) => option.value) : null;
    if (offered && !offered.includes(track)) track = '';
  } catch {
    // Storage is blocked: every track is counted until the reader chooses one.
  }
  const refresh = (): void => {
    const summary = summarize(cards, loadProgress(store), track, now());
    if (link) link.hidden = summary.total === 0;
    if (status) {
      status.textContent =
        summary.total === 0
          ? "Cette leçon n'a pas de carte de révision pour votre filière."
          : summaryLabel(summary);
    }
    if (!link) return;
    if (summary.started === 0) link.textContent = 'Commencer les cartes de cette leçon';
    else if (summary.due > 0) link.textContent = 'Réviser les cartes de cette leçon';
    else link.textContent = 'Continuer les cartes de cette leçon';
  };
  trackSelect?.addEventListener('change', () => {
    track = trackSelect.value;
    refresh();
  });
  refresh();
}
