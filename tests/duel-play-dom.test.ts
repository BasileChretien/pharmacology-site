// @vitest-environment happy-dom
import { describe, expect, it, vi } from 'vitest';
import type { DuelLesson } from '../src/lib/duel';
import { playDuel } from '../src/lib/duel-play-dom';
import type { Question } from '../src/lib/schemas';

const question = (id: string): Question => ({
  id,
  type: 'qru',
  tracks: ['all'],
  stem: `Question ${id} ?`,
  options: [
    { text: 'Juste', correct: true },
    { text: 'Faux', correct: false },
  ],
  explanation: 'Parce que.',
  sources: [],
});
const lesson: DuelLesson = { slug: 'lecon', title: 'Leçon', drafted: true, questions: [], sources: [] };

function answer(box: HTMLElement, option: number): void {
  box.querySelectorAll<HTMLInputElement>('input')[option]!.checked = true;
  box.querySelector('form')!.dispatchEvent(new Event('submit', { cancelable: true }));
}

describe('playDuel', () => {
  it('asks each question once and hands back one mark per question', () => {
    const box = document.createElement('div');
    const done = vi.fn(async (_results: boolean[]) => true);
    playDuel(box, [question('a'), question('b')], lesson, { friend: 'Fiole zen', theirs: null }, done);

    answer(box, 0);
    box.querySelector<HTMLButtonElement>('.suivante')!.click();
    answer(box, 1);
    box.querySelector<HTMLButtonElement>('.suivante')!.click();

    expect(done).toHaveBeenCalledTimes(1);
    expect(done).toHaveBeenCalledWith([true, false]);
  });

  it('sends the duel once when the last button is clicked twice', () => {
    const box = document.createElement('div');
    const done = vi.fn(async (_results: boolean[]) => true);
    playDuel(box, [question('a')], lesson, { friend: 'Fiole zen', theirs: null }, done);

    answer(box, 0);
    const last = box.querySelector<HTMLButtonElement>('.suivante')!;
    last.click();
    last.click();

    expect(done).toHaveBeenCalledTimes(1);
    expect(last.disabled).toBe(true);
  });

  it('shows the friend’s mark only after the student has answered', () => {
    const box = document.createElement('div');
    playDuel(box, [question('a')], lesson, { friend: 'Fiole zen', theirs: [true] }, vi.fn(async () => true));
    expect(box.textContent).not.toContain('Fiole zen : juste');
    answer(box, 1);
    expect(box.textContent).toContain('Fiole zen : juste');
  });

  it('lets the student send again when the first send failed, without replaying', async () => {
    const box = document.createElement('div');
    const done = vi
      .fn<(results: boolean[]) => Promise<boolean>>()
      .mockResolvedValueOnce(false)
      .mockResolvedValueOnce(true);
    playDuel(box, [question('a')], lesson, { friend: 'Fiole zen', theirs: null }, done);

    answer(box, 0);
    const last = box.querySelector<HTMLButtonElement>('.suivante')!;
    last.click();
    expect(last.disabled).toBe(true);
    await vi.waitFor(() => expect(last.disabled).toBe(false));
    expect(last.textContent).toBe("Réessayer l'envoi");

    last.click();
    await vi.waitFor(() => expect(done).toHaveBeenCalledTimes(2));
    expect(done).toHaveBeenLastCalledWith([true]);
    await vi.waitFor(() => expect(last.disabled).toBe(true));
  });

  it('offers to send again when the send throws', async () => {
    const box = document.createElement('div');
    const done = vi.fn<(results: boolean[]) => Promise<boolean>>().mockRejectedValue(new Error('offline'));
    playDuel(box, [question('a')], lesson, { friend: 'Fiole zen', theirs: null }, done);

    answer(box, 0);
    const last = box.querySelector<HTMLButtonElement>('.suivante')!;
    last.click();
    await vi.waitFor(() => expect(last.disabled).toBe(false));
  });
});
