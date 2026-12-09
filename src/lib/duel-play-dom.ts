// Shows the questions of a duel one at a time, then the recap of a played duel.
// Browser only. Text is always written as text, never as markup.
import type { DuelLesson } from './duel';
import { grade, isEmpty, isUnreadableNumber, type Response } from './quiz';
import type { Question } from './schemas';

const ANSWER_FIRST = 'Choisissez ou saisissez une réponse avant de valider.';
const RETRY = "Réessayer l'envoi";
const ONLY_A_NUMBER = 'Saisissez seulement le nombre, sans unité ni texte.';
const TYPE_HINT: Record<Question['type'], string> = {
  qru: 'Une seule réponse',
  qrm: 'Une ou plusieurs réponses',
  calcul: 'Réponse numérique : le nombre seul, sans unité',
  qroc: 'Réponse courte',
};

interface Attributes {
  class?: string;
  text?: string;
  [name: string]: string | undefined;
}

/** A new element; every attribute but "class" and "text" is set as written. */
export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  { class: className, text, ...attributes }: Attributes = {},
  children: readonly Node[] = [],
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  for (const [name, value] of Object.entries(attributes)) {
    if (value !== undefined) node.setAttribute(name, value);
  }
  node.append(...children);
  return node;
}

export function expectedAnswer(question: Question): string {
  if (question.options) {
    return question.options
      .filter((option) => option.correct)
      .map((option) => option.text)
      .join(' ; ');
  }
  return question.answer ?? '';
}

function sourcesLine(question: Question, lesson: DuelLesson): HTMLElement | null {
  const cited = lesson.sources.filter((source) => question.sources.includes(source.id));
  if (cited.length === 0) return null;
  const line = el('p', { class: 'meta', text: 'Sources : ' });
  cited.forEach((source, index) => {
    if (index > 0) line.append(' ; ');
    line.append(source.url ? el('a', { href: source.url, text: source.title }) : source.title);
  });
  return line;
}

function answerFields(question: Question): HTMLElement {
  if (!question.options) {
    return el('label', { class: 'saisie' }, [
      el('span', { text: 'Votre réponse' }),
      el('input', {
        type: 'text',
        name: 'reponse',
        inputmode: question.type === 'calcul' ? 'decimal' : 'text',
        autocomplete: 'off',
      }),
    ]);
  }
  const type = question.type === 'qru' ? 'radio' : 'checkbox';
  return el(
    'div',
    { class: 'options' },
    question.options.map((option, index) =>
      el('label', {}, [el('input', { type, name: 'reponse', value: String(index) }), el('span', { text: option.text })]),
    ),
  );
}

function readResponse(form: HTMLFormElement): Response {
  const text = form.querySelector<HTMLInputElement>('input[type="text"]');
  if (text) return { text: text.value };
  const ticked = [...form.querySelectorAll<HTMLInputElement>('input:checked')];
  return { selected: ticked.map((input) => Number(input.value)) };
}

export interface Players {
  /** The friend's pseudonym. */
  friend: string;
  /** The friend's marks, or null when the friend has not played yet. */
  theirs: readonly boolean[] | null;
}

function dots(results: readonly (boolean | undefined)[], total: number): HTMLElement {
  const list = el('span', { class: 'pastilles', 'aria-hidden': 'true' });
  for (let index = 0; index < total; index++) {
    const result = results[index];
    const state = result === undefined ? 'attente' : result ? 'juste' : 'faux';
    const dot = el('span', { class: `pastille ${state}`, text: result === undefined ? '' : result ? '✓' : '✗' });
    if (index === results.length - 1) dot.classList.add('nouvelle');
    list.append(dot);
  }
  return list;
}

function side(name: string, results: readonly boolean[] | null, total: number): HTMLElement {
  const points = results === null ? '?' : String(results.filter(Boolean).length);
  return el('div', { class: 'joueur' }, [
    el('span', { class: 'nom', text: name }),
    el('span', { class: 'points', text: points }),
    dots(results ?? [], total),
  ]);
}

/**
 * The two players face to face: a score and one dot per question. The dots are decoration
 * (a sign and a colour); the scores beside them are text, read by every reader.
 * `revealed` is how many of the friend's marks may be shown: no more than this player has
 * answered, so the suspense holds to the end.
 */
export function scoreboard(
  mine: readonly boolean[],
  players: Players,
  total: number,
  revealed: number = total,
): HTMLElement {
  return el('div', { class: 'affiche', role: 'group', 'aria-label': 'Score du duel' }, [
    side('Vous', mine, total),
    el('span', { class: 'contre', 'aria-hidden': 'true', text: 'contre' }),
    side(players.friend, players.theirs ? players.theirs.slice(0, revealed) : null, total),
  ]);
}

/**
 * Asks the questions in order, with the explanation after each answer. There is no timer:
 * every student takes the time they need. Calls `onDone` with one mark per question;
 * `onDone` answers whether the duel was sent. If it was not, the last button comes back
 * as "send again": the answers are kept, the student does not replay.
 */
export function playDuel(
  box: HTMLElement,
  questions: readonly Question[],
  lesson: DuelLesson,
  players: Players,
  onDone: (results: boolean[]) => Promise<boolean>,
): void {
  const results: boolean[] = [];
  const board = (): HTMLElement => scoreboard(results, players, questions.length, results.length);

  function ask(index: number): void {
    const question = questions[index];
    if (!question) return;
    const last = index === questions.length - 1;
    const progress = el('p', {
      class: 'bloc-label',
      tabindex: '-1',
      text: `Question ${index + 1} sur ${questions.length}`,
    });
    const reminder = el('p', { class: 'rappel meta', role: 'status' });
    reminder.hidden = true;
    const submit = el('button', { type: 'submit', text: 'Valider' });
    const form = el('form', {}, [
      el('fieldset', {}, [
        el('legend', { text: question.stem }),
        el('p', { class: 'meta', text: TYPE_HINT[question.type] }),
        answerFields(question),
      ]),
      submit,
      reminder,
    ]);
    const verdict = el('p', { class: 'verdict' });
    const next = el('button', {
      type: 'button',
      class: 'suivante',
      text: last ? 'Terminer le duel' : 'Question suivante',
    });
    const source = sourcesLine(question, lesson);
    const friendLine = el('p', { class: 'ami' });
    const feedback = el('div', { class: 'feedback', 'aria-live': 'polite' }, [
      verdict,
      friendLine,
      el('p', { text: question.explanation }),
      ...(source ? [source] : []),
      next,
    ]);
    feedback.hidden = true;
    const item = el('li', { class: 'question' }, [form, feedback]);
    const list = el('ol', { class: 'questions' }, [item]);
    // The list holds one question at a time: its number is the place in the duel.
    list.style.counterReset = `question ${index}`;

    form.addEventListener('submit', (event) => {
      event.preventDefault();
      const response = readResponse(form);
      const unreadable = isUnreadableNumber(question, response);
      const askAgain = isEmpty(response) || unreadable;
      reminder.hidden = !askAgain;
      reminder.textContent = unreadable ? ONLY_A_NUMBER : ANSWER_FIRST;
      if (askAgain) return;
      const correct = grade(question, response);
      results.push(correct);
      for (const input of form.querySelectorAll<HTMLInputElement | HTMLButtonElement>('input, button')) {
        input.disabled = true;
      }
      item.classList.add(correct ? 'is-correct' : 'is-wrong');
      verdict.textContent = correct
        ? 'Exact.'
        : `Pas tout à fait. Réponse attendue : ${expectedAnswer(question)}`;
      const theirs = players.theirs?.[index];
      friendLine.hidden = theirs === undefined;
      friendLine.textContent = `${players.friend} : ${theirs ? 'juste' : 'à revoir'} sur cette question.`;
      box.querySelector('.affiche')?.replaceWith(board());
      feedback.hidden = false;
      next.focus();
    });
    // One click only: a second one on the last question would send the duel twice.
    // One click at a time: a second one while the duel is being sent would send it twice.
    next.addEventListener('click', () => {
      if (next.disabled) return;
      next.disabled = true;
      if (!last) return ask(index + 1);
      const offerAgain = (): void => {
        next.disabled = false;
        next.textContent = RETRY;
        next.focus();
      };
      onDone(results).then((sent) => (sent ? undefined : offerAgain()), offerAgain);
    });

    box.replaceChildren(board(), progress, list);
    progress.focus();
  }

  ask(0);
}

function mark(correct: boolean | undefined): string {
  if (correct === undefined) return 'pas encore joué';
  return correct ? 'juste' : 'à revoir';
}

/**
 * The recap of a duel: for each question the mark of both players, in words, and for the
 * questions this player missed, the expected answer and its explanation.
 */
export function recap(
  questions: readonly (Question | null)[],
  mine: readonly boolean[],
  theirs: readonly boolean[] | null,
  friend: string,
  lesson: DuelLesson,
): HTMLElement {
  return el(
    'ol',
    { class: 'recap' },
    questions.map((question, index) => {
      const item = el('li', { class: mine[index] ? 'is-correct' : 'is-wrong' }, [
        el('p', { class: 'enonce', text: question?.stem ?? 'Question retirée de la leçon depuis ce duel.' }),
        el('p', { class: 'meta', text: `Vous : ${mark(mine[index])} · ${friend} : ${mark(theirs?.[index])}` }),
      ]);
      if (question && !mine[index]) {
        const source = sourcesLine(question, lesson);
        item.append(
          el('div', { class: 'feedback' }, [
            el('p', { class: 'verdict', text: `Réponse attendue : ${expectedAnswer(question)}` }),
            el('p', { text: question.explanation }),
            ...(source ? [source] : []),
          ]),
        );
      }
      return item;
    }),
  );
}
