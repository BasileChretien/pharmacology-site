// Under a lesson: where the reader stands with the lesson's review cards.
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
  const link = root.querySelector('a.btn');
  const refresh = (): void => {
    const summary = summarize(cards, loadProgress(store), trackSelect?.value ?? '', now());
    if (status) status.textContent = summaryLabel(summary);
    if (!link) return;
    if (summary.started === 0) link.textContent = 'Commencer les cartes de cette leçon';
    else if (summary.due > 0) link.textContent = 'Réviser les cartes de cette leçon';
    else link.textContent = 'Continuer les cartes de cette leçon';
  };
  trackSelect?.addEventListener('change', refresh);
  refresh();
}
