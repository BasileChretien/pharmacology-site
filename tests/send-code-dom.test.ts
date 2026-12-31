// @vitest-environment happy-dom
// The form that asks for a sign-in code, shared by the review page and the duels page.
import { beforeEach, expect, it, vi } from 'vitest';
import { SEND_LIMIT_MS, wireSendCode } from '../src/lib/send-code-dom';

const settle = async (): Promise<void> => {
  for (let i = 0; i < 30; i += 1) await Promise.resolve();
};

function mount(send: (email: string, returnTo: string) => Promise<void>) {
  document.body.innerHTML = `<form><input type="email" name="email" /><p class="suivi-envoi"></p>
    <button type="submit">Recevoir un code</button><button type="button" class="deja-code">J'ai déjà un code</button></form>`;
  const form = document.querySelector('form')!;
  const askForCode = vi.fn((_sentence: string) => {});
  wireSendCode({ form, send, askForCode, explain: () => 'Raison du refus.' });
  const email = form.querySelector('input')!;
  const buttons = [...form.querySelectorAll('button')];
  return {
    askForCode,
    email,
    note: () => form.querySelector('.suivi-envoi')!.textContent,
    busy: () => buttons.map((button) => button.disabled),
    alreadyHaveOne: () => buttons[1]!.click(),
    submit: async (): Promise<void> => {
      form.dispatchEvent(new Event('submit', { cancelable: true }));
      await settle();
    },
  };
}

beforeEach(() => {
  vi.useRealTimers();
});

it('takes nothing else while the message leaves, then asks for its code', async () => {
  let sent = (): void => {};
  const send = vi.fn(() => new Promise<void>((resolve) => (sent = resolve)));
  const page = mount(send);
  page.email.value = 'eleve@exemple.fr';
  await page.submit();
  expect(page.note()).toBe('Envoi du code…');
  expect(page.busy()).toEqual([true, true]);
  expect(page.email.readOnly).toBe(true);
  await page.submit();
  page.alreadyHaveOne();
  expect(send).toHaveBeenCalledTimes(1);
  expect(page.askForCode).not.toHaveBeenCalled();

  sent();
  await settle();
  expect(page.askForCode).toHaveBeenCalledTimes(1);
  expect(page.askForCode.mock.calls[0]![0]).toContain('envoyé à eleve@exemple.fr');
  expect(page.note()).toBe('');
  expect(page.busy()).toEqual([false, false]);
  expect(page.email.readOnly).toBe(false);
});

it('says beside the field why the message did not leave, and lets the reader try again', async () => {
  const page = mount(() => Promise.reject(new Error('refused')));
  page.email.value = 'eleve@exemple.fr';
  await page.submit();
  expect(page.note()).toBe('Raison du refus.');
  expect(page.busy()).toEqual([false, false]);
  expect(document.activeElement).toBe(page.email);
  expect(page.askForCode).not.toHaveBeenCalled();
});

it('gives up on a silent server, and a late answer does not disturb a code being typed', async () => {
  vi.useFakeTimers();
  let sent = (): void => {};
  const page = mount(() => new Promise((resolve) => (sent = resolve)));
  page.email.value = 'eleve@exemple.fr';
  await page.submit();
  await vi.advanceTimersByTimeAsync(SEND_LIMIT_MS);
  await settle();
  expect(page.note()).toContain("J'ai déjà un code");
  expect(page.busy()).toEqual([false, false]);
  page.alreadyHaveOne();
  expect(page.askForCode).toHaveBeenCalledTimes(1);
  sent();
  await settle();
  expect(page.askForCode).toHaveBeenCalledTimes(1);
});
