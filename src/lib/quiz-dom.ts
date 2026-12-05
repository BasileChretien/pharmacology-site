// Wires the practice questions (Quiz.astro) to the grading rules. Browser only.
import { countLabel, grade, isEmpty, isUnreadableNumber, score, type Response } from './quiz';
import type { Question } from './schemas';

const ANSWER_FIRST = 'Choisissez ou saisissez une réponse avant de valider.';
const ONLY_A_NUMBER = 'Saisissez seulement le nombre, sans unité ni texte.';

function readQuestions(box: HTMLElement): Question[] {
  const data: unknown = JSON.parse(box.querySelector('.quiz-data')?.textContent ?? '[]');
  return Array.isArray(data) ? (data as Question[]) : [];
}

function readResponse(form: HTMLFormElement): Response {
  const ticked = [...form.querySelectorAll<HTMLInputElement>('input:checked')];
  const text = form.querySelector<HTMLInputElement>('input[type="text"]');
  return text ? { text: text.value } : { selected: ticked.map((input) => Number(input.value)) };
}

function expectedAnswer(question: Question): string {
  if (question.options) {
    return question.options.filter((o) => o.correct).map((o) => o.text).join(' ; ');
  }
  return question.answer ?? '';
}

function mount(box: HTMLElement): void {
  const questions = readQuestions(box);
  const items = [...box.querySelectorAll<HTMLElement>('li.question')];
  const summary = box.querySelector<HTMLElement>('.bilan');
  const restart = box.querySelector<HTMLButtonElement>('.recommencer');
  const count = box.querySelector<HTMLElement>('.nombre');
  const results = new Map<number, boolean>();

  /** Questions written for another track are hidden by the track selector. */
  const visible = (): HTMLElement[] => items.filter((item) => !item.hidden);

  const trackChosen = (): boolean =>
    (document.querySelector<HTMLSelectElement>('#filiere')?.value ?? '') !== '';

  function showSummary(): void {
    const shown = new Set(visible().map((item) => Number(item.dataset.index)));
    if (count) count.textContent = countLabel(shown.size, trackChosen());
    const { correct, answered } = score(
      [...results].filter(([index]) => shown.has(index)).map(([, correct]) => correct),
    );
    if (summary) {
      summary.textContent =
        answered === 0 ? '' : `${correct} bonne${correct > 1 ? 's' : ''} réponse${correct > 1 ? 's' : ''} sur ${answered}.`;
    }
    if (restart) restart.hidden = answered === 0;
  }

  for (const item of items) {
    const index = Number(item.dataset.index);
    const question = questions[index];
    const form = item.querySelector('form');
    const feedback = item.querySelector<HTMLElement>('.feedback');
    const verdict = item.querySelector<HTMLElement>('.verdict');
    if (!question || !form) continue;

    form.addEventListener('submit', (event) => {
      event.preventDefault();
      if (results.has(index)) return;
      const response = readResponse(form);
      const reminder = form.querySelector<HTMLElement>('.rappel');
      // Neither a stray click on "Valider" nor a number typed with its unit costs the question:
      // the reader is asked again.
      const unreadable = isUnreadableNumber(question, response);
      const askAgain = isEmpty(response) || unreadable;
      if (reminder) {
        reminder.hidden = !askAgain;
        reminder.textContent = unreadable ? ONLY_A_NUMBER : ANSWER_FIRST;
      }
      if (askAgain) return;
      const correct = grade(question, response);
      results.set(index, correct);
      for (const input of form.querySelectorAll<HTMLInputElement | HTMLButtonElement>('input, button')) {
        input.disabled = true;
      }
      item.classList.add(correct ? 'is-correct' : 'is-wrong');
      if (verdict) {
        verdict.textContent = correct
          ? 'Exact.'
          : `Pas tout à fait. Réponse attendue : ${expectedAnswer(question)}`;
      }
      if (feedback) feedback.hidden = false;
      showSummary();
    });
  }

  restart?.addEventListener('click', () => {
    results.clear();
    for (const item of items) {
      item.classList.remove('is-correct', 'is-wrong');
      item.querySelector('form')?.reset();
      const reminder = item.querySelector<HTMLElement>('.rappel');
      if (reminder) reminder.hidden = true;
      for (const input of item.querySelectorAll<HTMLInputElement | HTMLButtonElement>('input, button')) {
        input.disabled = false;
      }
      const feedback = item.querySelector<HTMLElement>('.feedback');
      if (feedback) feedback.hidden = true;
    }
    showSummary();
    visible()[0]?.scrollIntoView({ block: 'start' });
  });

  // The track selector hides questions in its own handler: recount once it has run.
  document.querySelector('#filiere')?.addEventListener('change', () => setTimeout(showSummary, 0));
  setTimeout(showSummary, 0);
}

export function mountQuizzes(root: ParentNode): void {
  for (const box of root.querySelectorAll<HTMLElement>('section.quiz')) mount(box);
}
