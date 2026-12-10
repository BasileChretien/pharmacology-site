// The menu's count of cards to review, on every page. It reads the saved progress only.
import { loadProgress, type KeyValueStore } from './progress-store';
import { countDue } from './progress-summary';

/** Sent on the document when the saved progress changes, so that the count follows. */
export const PROGRESS_EVENT = 'progression';

/** Shows the count in the menu link, or hides it when nothing is due. */
export function showDue(mark: HTMLElement, store: KeyValueStore, now: Date): void {
  const due = countDue(loadProgress(store), now);
  const number = mark.querySelector('.nombre');
  const words = mark.querySelector('.sr-only');
  if (number) number.textContent = String(due);
  if (words) words.textContent = due > 1 ? ' cartes à revoir' : ' carte à revoir';
  mark.hidden = due === 0;
}

export function wireDue(root: ParentNode, store: KeyValueStore): void {
  const mark = root.querySelector<HTMLElement>('.a-revoir');
  if (!mark) return;
  const refresh = (): void => showDue(mark, store, new Date());
  document.addEventListener(PROGRESS_EVENT, refresh);
  refresh();
}
