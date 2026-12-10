// @vitest-environment happy-dom
// The form where a reader names the lessons of an exam and its date.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { loadPlan, savePlan } from '../src/lib/exam';
import { mountExamPanel } from '../src/lib/exam-dom';

const now = new Date(2026, 11, 10, 10, 0);
const PANEL = `<section class="partiel"><form>
    <input type="checkbox" name="lecons" value="l1" />
    <input type="checkbox" name="lecons" value="l2" />
    <input type="date" name="date" />
    <button type="submit">Enregistrer</button>
    <button type="button" class="supprimer">Supprimer ce partiel</button>
    <p class="message"></p>
  </form></section>`;

function mount() {
  document.body.innerHTML = PANEL;
  const root = document.querySelector<HTMLElement>('.partiel')!;
  const onChange = vi.fn();
  const panel = mountExamPanel(root, localStorage, onChange, () => now);
  const box = (value: string): HTMLInputElement =>
    root.querySelector<HTMLInputElement>(`input[value="${value}"]`)!;
  const date = root.querySelector<HTMLInputElement>('input[name="date"]')!;
  return {
    panel,
    onChange,
    box,
    date,
    submit: () => root.querySelector('form')!.dispatchEvent(new Event('submit', { cancelable: true })),
    remove: () => root.querySelector<HTMLElement>('.supprimer')!.click(),
    message: () => root.querySelector('.message')?.textContent ?? '',
  };
}

beforeEach(() => localStorage.clear());

describe('the exam form', () => {
  it('starts empty, with no date before today', () => {
    const { panel, date, box } = mount();
    expect(panel.current()).toBeNull();
    expect(date.min).toBe('2026-12-10');
    expect(box('l1').checked).toBe(false);
  });

  it('shows the saved plan again', () => {
    savePlan(localStorage, { lessons: ['l2'], date: '2026-12-20' });
    const { panel, date, box } = mount();
    expect(panel.current()).toEqual({ lessons: ['l2'], date: '2026-12-20' });
    expect([box('l1').checked, box('l2').checked]).toEqual([false, true]);
    expect(date.value).toBe('2026-12-20');
  });

  it('saves the ticked lessons and the date, and tells the page', () => {
    const { panel, onChange, box, date, submit, message } = mount();
    box('l1').checked = true;
    date.value = '2026-12-24';
    submit();
    expect(panel.current()).toEqual({ lessons: ['l1'], date: '2026-12-24' });
    expect(loadPlan(localStorage)).toEqual({ lessons: ['l1'], date: '2026-12-24' });
    expect(message()).toBe('Partiel enregistré sur cet appareil.');
    expect(onChange).toHaveBeenCalledTimes(1);
  });

  it('accepts an exam today', () => {
    const { panel, box, date, submit } = mount();
    box('l1').checked = true;
    date.value = '2026-12-10';
    submit();
    expect(panel.current()?.date).toBe('2026-12-10');
  });

  it('asks for a lesson, a date, and a date that has not passed', () => {
    const { panel, onChange, box, date, submit, message } = mount();
    submit();
    expect(message()).toBe('Cochez au moins une leçon.');
    box('l1').checked = true;
    submit();
    expect(message()).toBe('Donnez la date du partiel.');
    date.value = '2026-12-09';
    submit();
    expect(message()).toBe('Cette date est déjà passée.');
    expect(panel.current()).toBeNull();
    expect(onChange).not.toHaveBeenCalled();
  });

  it('deletes the plan and empties the form', () => {
    savePlan(localStorage, { lessons: ['l2'], date: '2026-12-20' });
    const { panel, onChange, box, date, remove } = mount();
    remove();
    expect(panel.current()).toBeNull();
    expect(loadPlan(localStorage)).toBeNull();
    expect(box('l2').checked).toBe(false);
    expect(date.value).toBe('');
    expect(onChange).toHaveBeenCalledTimes(1);
  });
});
