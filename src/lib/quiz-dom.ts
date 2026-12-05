// Wires the practice questions (Quiz.astro) to the grading rules. Browser only.
import { grade, score, type Response } from './quiz';
import type { Question } from './schemas';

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
  const results = new Map<number, boolean>();

  function showSummary(): void {
    const { correct, answered } = score([...results.values()]);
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
      const correct = grade(question, readResponse(form));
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
      for (const input of item.querySelectorAll<HTMLInputElement | HTMLButtonElement>('input, button')) {
        input.disabled = false;
      }
      const feedback = item.querySelector<HTMLElement>('.feedback');
      if (feedback) feedback.hidden = true;
    }
    showSummary();
    items[0]?.scrollIntoView({ block: 'start' });
  });
}

export function mountQuizzes(root: ParentNode): void {
  for (const box of root.querySelectorAll<HTMLElement>('section.quiz')) mount(box);
}
