// Runs an exam simulator (MockExam.astro): start, clock, questions, correction. Browser only.
import { strings } from '../i18n';
import { numberFormatter } from './diagram';
import { clock, examScore, mark, type ExamItem } from './mock-exam';
import { isEmpty, parseNumber, type Response } from './quiz';

const ONLY_A_NUMBER = 'Saisissez seulement le nombre, sans unité ni texte.';
const ANSWER_FIRST = 'Répondez avant de valider : une réponse validée ne se change plus.';
const TIME_UP = 'Le temps est écoulé. Vous pouvez finir : le dépassement est affiché.';
const LAST_MINUTE = 'Il reste une minute.';
const format = numberFormatter(strings.locale, 2);

function readItems(box: HTMLElement): ExamItem[] {
  const data: unknown = JSON.parse(box.querySelector('.examen-data')?.textContent ?? '[]');
  return Array.isArray(data) ? (data as ExamItem[]) : [];
}

const plural = (n: number): string => (n >= 2 ? 's' : '');

function verdictOf(points: number, total: number, answered: boolean): string {
  const earned = `${format(points)} point${plural(points)} sur ${format(total)}`;
  if (!answered) return `Sans réponse. ${earned}.`;
  if (points >= total) return `Exact. ${earned}.`;
  return points > 0 ? `En partie. ${earned}.` : `Pas tout à fait. ${earned}.`;
}

export function mountMockExam(box: HTMLElement, now: () => number = Date.now): void {
  const items = readItems(box);
  const rows = items.map((item) => box.querySelector<HTMLElement>(`li.question[data-item="${item.id}"]`)!);
  const progressive = box.dataset.progressive === 'oui';
  const seconds = Number(box.dataset.minutes) * 60;
  const part = <T extends HTMLElement = HTMLElement>(selector: string): T => box.querySelector<T>(selector)!;
  const [start, paper, result] = [part('.depart'), part('.epreuve'), part('.resultat')];
  const [timeBox, time, alert, note] = [part('.chrono'), part('.temps'), part('.alerte'), part('.note')];
  const finishButton = part<HTMLButtonElement>('.terminer');
  let ticking: ReturnType<typeof setInterval> | undefined;
  let finished = false;

  const inputsOf = (row: HTMLElement) => [
    ...row.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>('form input, form textarea'),
  ];

  function responseOf(index: number): Response {
    const [item, row] = [items[index]!, rows[index]!];
    if (item.type === 'redaction') {
      return {
        selected: [...row.querySelectorAll<HTMLInputElement>('.grille input:checked')].map((i) => Number(i.value)),
      };
    }
    if (item.options) {
      return {
        selected: [...row.querySelectorAll<HTMLInputElement>('form input:checked')].map((i) => Number(i.value)),
      };
    }
    return {
      text: row.querySelector<HTMLInputElement>('form input')?.value ?? '',
    };
  }

  /** Something was written or ticked, whatever its worth. */
  function isAnswered(index: number): boolean {
    if (items[index]!.type === 'redaction') return (rows[index]!.querySelector('textarea')?.value ?? '').trim() !== '';
    return !isEmpty(responseOf(index));
  }

  function remind(row: HTMLElement, text: string): void {
    const reminder = row.querySelector<HTMLElement>('.rappel');
    if (!reminder) return;
    reminder.hidden = text === '';
    reminder.textContent = text;
  }

  const unreadable = (index: number): boolean =>
    items[index]!.type === 'calcul' && isAnswered(index) && parseNumber(responseOf(index).text ?? '') === null;

  /** Once the announced number of answers is ticked, the others wait until one is unticked. */
  function holdLimit(row: HTMLElement): void {
    const limit = Number(row.dataset.limit);
    const boxes = [...row.querySelectorAll<HTMLInputElement>('form input[type="checkbox"]')];
    if (!limit || boxes.length === 0) return;
    const full = boxes.filter((b) => b.checked).length >= limit;
    for (const b of boxes) b.disabled = full && !b.checked;
  }

  function lock(row: HTMLElement, locked: boolean): void {
    for (const input of [...inputsOf(row), ...row.querySelectorAll<HTMLButtonElement>('form button')])
      input.disabled = locked;
  }

  function showNote(): void {
    const responses = new Map(items.map((item, i) => [item.id, responseOf(i)]));
    const { points, total, outOf20 } = examScore(items, responses);
    note.textContent = `${format(points)} point${plural(points)} sur ${format(total)}, soit ${numberFormatter(strings.locale, 1)(outOf20)} sur 20.`;
    items.forEach((item, i) => {
      const row = rows[i]!;
      const earned = mark(item, responses.get(item.id)!);
      row.classList.toggle('is-correct', earned >= item.points);
      row.classList.toggle('is-wrong', earned < item.points);
      const verdict = row.querySelector<HTMLElement>('.verdict');
      if (verdict) {
        verdict.textContent =
          item.type === 'redaction'
            ? `${format(earned)} point${plural(earned)} sur ${format(item.points)}, selon votre grille.`
            : verdictOf(earned, item.points, isAnswered(i));
      }
    });
  }

  function finish(): void {
    if (finished) return;
    // A number typed with its unit is worth asking again: the reader knew the answer.
    const again = items.findIndex((_, i) => !rows[i]!.hidden && unreadable(i));
    if (again >= 0) {
      remind(rows[again]!, ONLY_A_NUMBER);
      rows[again]!.querySelector<HTMLInputElement>('form input')?.focus();
      return;
    }
    finished = true;
    clearInterval(ticking);
    timeBox.hidden = true;
    alert.textContent = '';
    for (const row of rows) {
      row.hidden = false;
      lock(row, true);
      remind(row, '');
      row.querySelector<HTMLElement>('.feedback')!.hidden = false;
    }
    finishButton.hidden = true;
    part('.a-corriger').hidden = !items.some((item) => item.type === 'redaction');
    result.hidden = false;
    showNote();
    result.focus();
  }

  function validate(index: number): void {
    const row = rows[index]!;
    if (!progressive || finished) return;
    if (unreadable(index)) return remind(row, ONLY_A_NUMBER);
    if (!isAnswered(index)) return remind(row, ANSWER_FIRST);
    remind(row, '');
    lock(row, true);
    row.querySelector<HTMLElement>('form button')!.hidden = true;
    const next = rows[index + 1];
    if (!next) return finish();
    next.hidden = false;
    // New facts of the case come first: a screen reader would otherwise skip them.
    next.querySelector<HTMLElement>('.suite, input, textarea')?.focus();
  }

  function runClock(): void {
    const begun = now();
    let warned = false;
    let over = false;
    const show = (): void => {
      const left = seconds - Math.floor((now() - begun) / 1000);
      time.textContent = clock(left);
      if (left <= 60 && left > 0 && !warned) {
        warned = true;
        alert.textContent = LAST_MINUTE;
      }
      if (left <= 0 && !over) {
        over = true;
        timeBox.classList.add('depasse');
        alert.textContent = TIME_UP;
      }
    };
    show();
    ticking = setInterval(show, 1000);
  }

  function begin(): void {
    finished = false;
    const timed = !part<HTMLInputElement>('.libre').checked;
    start.hidden = true;
    paper.hidden = false;
    timeBox.hidden = !timed;
    timeBox.classList.remove('depasse');
    alert.textContent = '';
    finishButton.hidden = progressive;
    rows.forEach((row, i) => {
      row.hidden = progressive && i > 0;
    });
    if (timed) runClock();
    part('.enonce').focus();
  }

  function reset(): void {
    clearInterval(ticking);
    for (const row of rows) {
      row.querySelector('form')!.reset();
      for (const b of row.querySelectorAll<HTMLInputElement>('.grille input')) b.checked = false;
      lock(row, false);
      row.classList.remove('is-correct', 'is-wrong');
      row.querySelector<HTMLElement>('.feedback')!.hidden = true;
      const button = row.querySelector<HTMLElement>('form button');
      if (button) button.hidden = false;
    }
    result.hidden = true;
    paper.hidden = true;
    start.hidden = false;
    part<HTMLButtonElement>('.commencer').focus();
  }

  rows.forEach((row, index) => {
    row.querySelector('form')!.addEventListener('submit', (event) => {
      event.preventDefault();
      validate(index);
    });
    row.addEventListener('change', () => {
      if (finished) showNote();
      else holdLimit(row);
    });
  });
  part('.commencer').addEventListener('click', begin);
  finishButton.addEventListener('click', finish);
  part('.recommencer').addEventListener('click', reset);
}
