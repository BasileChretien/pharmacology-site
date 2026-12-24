// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ExamItem } from '../src/lib/mock-exam';
import { mountMockExam } from '../src/lib/mock-exam-dom';

const base = { stem: 's', explanation: 'e', sources: [] };
const ITEMS: ExamItem[] = [
  {
    ...base,
    id: 'a',
    type: 'qru',
    points: 1,
    options: [
      { text: 'x', correct: false },
      { text: 'y', correct: true },
    ],
  },
  {
    ...base,
    id: 'b',
    type: 'qrp',
    points: 1,
    options: [
      { text: '1', correct: true },
      { text: '2', correct: true },
      { text: '3', correct: false },
    ],
  },
  { ...base, id: 'c', type: 'calcul', points: 2, answer: '2,5' },
  {
    ...base,
    id: 'd',
    type: 'redaction',
    points: 4,
    model: 'm',
    criteria: [
      { text: 'k1', points: 1 },
      { text: 'k2', points: 1 },
    ],
  },
];

function field(item: ExamItem): string {
  if (item.options) {
    const type = item.type === 'qru' ? 'radio' : 'checkbox';
    return item.options.map((_, i) => `<input type="${type}" name="${item.id}" value="${i}">`).join('');
  }
  return item.type === 'redaction' ? '<textarea></textarea>' : '<input type="text">';
}

function page(progressive: boolean, items = ITEMS): HTMLElement {
  document.body.innerHTML = `<section class="examen" data-minutes="2" data-progressive="${progressive ? 'oui' : 'non'}">
    <script type="application/json" class="examen-data">${JSON.stringify(items)}</script>
    <div class="depart"><input type="checkbox" class="libre"><button class="commencer"></button></div>
    <div class="epreuve" hidden><p class="chrono" hidden><span class="temps"></span></p><p class="alerte"></p>
      <div class="enonce" tabindex="-1"></div><ol>${items
        .map(
          (
            item,
          ) => `<li class="question" data-item="${item.id}" data-limit="${item.type === 'qrp' ? 2 : ''}"><form>${field(item)}
            <p class="rappel" hidden></p>${progressive ? '<button type="submit"></button>' : ''}</form>
            <div class="feedback" hidden><p class="verdict"></p>${(item.criteria ?? []).map((_, i) => `<div class="grille"><input type="checkbox" value="${i}"></div>`).join('')}</div></li>`,
        )
        .join('')}</ol><button class="terminer"></button></div>
    <div class="resultat" hidden tabindex="-1"><p class="note"></p><p class="a-corriger"></p><button class="recommencer"></button></div></section>`;
  return document.querySelector<HTMLElement>('section')!;
}

const one = <T extends HTMLElement = HTMLElement>(selector: string): T => document.querySelector<T>(selector)!;
const row = (id: string): HTMLElement => one(`li[data-item="${id}"]`);
const tick = (id: string, value: number): void =>
  row(id).querySelector<HTMLInputElement>(`form input[value="${value}"]`)!.click();
const type = (id: string, text: string): void => {
  row(id).querySelector<HTMLInputElement>('form input, form textarea')!.value = text;
};
const submit = (id: string): boolean =>
  row(id)
    .querySelector('form')!
    .dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe('a free-order paper', () => {
  it('shows nothing of the correction before the end, then the mark', () => {
    mountMockExam(page(false));
    one('.commencer').click();
    expect(row('d').hidden).toBe(false);
    tick('a', 1);
    tick('b', 0);
    tick('b', 1);
    type('c', '2,5');
    expect(one('.resultat').hidden).toBe(true);
    expect(row('a').querySelector<HTMLElement>('.feedback')!.hidden).toBe(true);
    one('.terminer').click();
    expect(one('.note').textContent).toBe('4 points sur 8, soit 10 sur 20.');
    expect(row('a').querySelector('.verdict')!.textContent).toBe('Exact. 1 point sur 1.');
  });

  it('adds what the reader ticks in the marking grid', () => {
    mountMockExam(page(false));
    one('.commencer').click();
    type('d', 'ma réponse');
    one('.terminer').click();
    expect(one('.note').textContent).toMatch(/^0 point sur 8/);
    row('d').querySelector<HTMLInputElement>('.grille input')!.click();
    expect(one('.note').textContent).toMatch(/^2 points sur 8/);
  });

  it('holds back a further tick once the announced number is reached', () => {
    mountMockExam(page(false));
    one('.commencer').click();
    tick('b', 0);
    tick('b', 2);
    const second = row('b').querySelector<HTMLInputElement>('input[value="1"]')!;
    expect(second.disabled).toBe(true);
    tick('b', 2);
    expect(second.disabled).toBe(false);
  });

  it('asks again for a number typed with its unit instead of marking it wrong', () => {
    mountMockExam(page(false));
    one('.commencer').click();
    type('c', '2,5 mL');
    one('.terminer').click();
    expect(one('.resultat').hidden).toBe(true);
    expect(row('c').querySelector('.rappel')!.textContent).toContain('nombre');
    type('c', '2,5');
    one('.terminer').click();
    expect(one('.resultat').hidden).toBe(false);
  });

  it('starts afresh, with every field open again', () => {
    mountMockExam(page(false));
    one('.commencer').click();
    tick('a', 0);
    type('d', 'texte');
    one('.terminer').click();
    one('.recommencer').click();
    expect(one('.depart').hidden).toBe(false);
    one('.commencer').click();
    expect(row('a').querySelector<HTMLInputElement>('input')!.checked).toBe(false);
    expect(row('a').querySelector<HTMLInputElement>('input')!.disabled).toBe(false);
    expect(row('d').querySelector('textarea')!.value).toBe('');
    expect(row('a').className).toBe('question');
  });
});

describe('a progressive case', () => {
  it('opens the next question once the answer is validated, and locks it', () => {
    mountMockExam(page(true));
    one('.commencer').click();
    expect(row('b').hidden).toBe(true);
    submit('a');
    expect(row('b').hidden).toBe(true);
    expect(row('a').querySelector('.rappel')!.textContent).not.toBe('');
    tick('a', 1);
    submit('a');
    expect(row('b').hidden).toBe(false);
    expect(row('a').querySelector<HTMLInputElement>('input')!.disabled).toBe(true);
    expect(row('a').querySelector<HTMLElement>('.feedback')!.hidden).toBe(true);
  });

  it('moves the focus to the new facts of the case when there are some', () => {
    const box = page(true);
    row('b').insertAdjacentHTML('afterbegin', '<p class="suite" tabindex="-1">Suite</p>');
    mountMockExam(box);
    one('.commencer').click();
    tick('a', 1);
    submit('a');
    expect(document.activeElement!.className).toBe('suite');
    tick('b', 0);
    submit('b');
    expect(document.activeElement!.tagName).toBe('INPUT');
  });

  it('ends with the last question', () => {
    mountMockExam(page(true, ITEMS.slice(0, 1)));
    one('.commencer').click();
    tick('a', 1);
    submit('a');
    expect(one('.resultat').hidden).toBe(false);
    expect(one('.note').textContent).toBe('1 point sur 1, soit 20 sur 20.');
  });
});

describe('the clock', () => {
  it('counts down, warns at one minute, and does not stop the paper at zero', () => {
    mountMockExam(page(false));
    one('.commencer').click();
    expect(one('.temps').textContent).toBe('02:00');
    vi.advanceTimersByTime(60_000);
    expect(one('.temps').textContent).toBe('01:00');
    expect(one('.alerte').textContent).toContain('une minute');
    vi.advanceTimersByTime(65_000);
    expect(one('.temps').textContent).toBe('+00:05');
    expect(one('.alerte').textContent).toContain('écoulé');
    expect(one('.resultat').hidden).toBe(true);
  });

  it('stays away when the reader asks for no clock', () => {
    mountMockExam(page(false));
    one<HTMLInputElement>('.libre').checked = true;
    one('.commencer').click();
    expect(one('.chrono').hidden).toBe(true);
  });
});
