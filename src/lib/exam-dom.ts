// The form of "Je prépare un partiel" on the review page: lessons, date, save, delete.
import { clearPlan, daysUntil, loadPlan, readPlan, savePlan, type ExamPlan } from './exam';
import type { KeyValueStore } from './progress-store';

export interface ExamPanel {
  /** The saved plan, or null. */
  current: () => ExamPlan | null;
}

function isoDay(day: Date): string {
  const two = (n: number): string => String(n).padStart(2, '0');
  return `${day.getFullYear()}-${two(day.getMonth() + 1)}-${two(day.getDate())}`;
}

export function mountExamPanel(
  panel: HTMLElement,
  store: KeyValueStore,
  onChange: () => void,
  now: () => Date = () => new Date(),
): ExamPanel {
  const form = panel.querySelector<HTMLFormElement>('form');
  const boxes = [...panel.querySelectorAll<HTMLInputElement>('input[name="lecons"]')];
  const dateInput = panel.querySelector<HTMLInputElement>('input[name="date"]');
  const message = panel.querySelector<HTMLElement>('.message');
  let plan = loadPlan(store);

  const say = (text: string): void => {
    if (message) message.textContent = text;
  };

  function fill(): void {
    for (const box of boxes) box.checked = plan?.lessons.includes(box.value) ?? false;
    if (dateInput) {
      dateInput.min = isoDay(now());
      dateInput.value = plan?.date ?? '';
    }
  }

  form?.addEventListener('submit', (event) => {
    event.preventDefault();
    const lessons = boxes.filter((box) => box.checked).map((box) => box.value);
    if (lessons.length === 0) return say('Cochez au moins une leçon.');
    const typed = readPlan({ lessons, date: dateInput?.value ?? '' });
    if (typed === null) return say('Donnez la date du partiel.');
    if (daysUntil(typed, now()) < 0) return say('Cette date est déjà passée.');
    plan = typed;
    say(
      savePlan(store, typed)
        ? 'Partiel enregistré sur cet appareil.'
        : "Le partiel n'a pas pu être enregistré sur cet appareil : il vaut pour cette visite.",
    );
    onChange();
  });

  panel.querySelector('.supprimer')?.addEventListener('click', () => {
    clearPlan(store);
    plan = null;
    fill();
    say('Partiel supprimé. Votre progression sur les cartes est conservée.');
    onChange();
  });

  fill();
  return { current: () => plan };
}
