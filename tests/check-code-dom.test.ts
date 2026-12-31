// @vitest-environment happy-dom
// The form that takes the sign-in code, shared by the review page and the duels page.
import { beforeEach, expect, it, vi } from 'vitest';
import { CHECK_LIMIT_MS, wireCheckCode } from '../src/lib/check-code-dom';

const settle = async (): Promise<void> => {
  for (let i = 0; i < 30; i += 1) await Promise.resolve();
};

function mount(check: (code: string) => Promise<void>, signedIn = vi.fn(async (): Promise<boolean> => true)) {
  document.body.innerHTML = `<form><input type="text" name="code" /><p class="suivi-code"></p><p class="erreur-code"></p>
    <button type="submit">Se connecter</button><button type="button" class="autre-adresse">Changer</button></form>`;
  const form = document.querySelector('form')!;
  wireCheckCode({ form, check, signedIn, explain: () => 'Raison du refus.' });
  const code = form.querySelector('input')!;
  code.value = '123456';
  return {
    code,
    signedIn,
    note: () => form.querySelector('.suivi-code')!.textContent,
    problem: () => form.querySelector('.erreur-code')!.textContent,
    busy: () => [...form.querySelectorAll('button')].map((button) => button.disabled),
    submit: async (): Promise<void> => {
      form.dispatchEvent(new Event('submit', { cancelable: true }));
      await settle();
    },
  };
}

/** A server that answers when told to. */
function slowServer() {
  const requests: { accept: () => void; refuse: () => void }[] = [];
  const check = vi.fn(
    (_code: string) =>
      new Promise<void>((resolve, reject) => {
        requests.push({ accept: resolve, refuse: () => reject(new Error('refused')) });
      }),
  );
  return { requests, check };
}

beforeEach(() => {
  vi.useRealTimers();
});

it('says that the code is being checked, and takes one tap only', async () => {
  const { requests, check } = slowServer();
  const page = mount(check);
  await page.submit();
  expect(page.note()).toBe('Connexion en cours…');
  expect(page.busy()).toEqual([true, true]);
  expect(page.code.readOnly).toBe(true);
  await page.submit();
  expect(check).toHaveBeenCalledTimes(1);

  requests[0]!.accept();
  await settle();
  expect(page.signedIn).toHaveBeenCalledTimes(1);
  expect(page.note()).toBe('');
  expect(page.problem()).toBe('');
  expect(page.busy()).toEqual([false, false]);
  expect(page.code.readOnly).toBe(false);
});

it('says why the code was refused, and lets the reader try again', async () => {
  const page = mount(() => Promise.reject(new Error('refused')));
  await page.submit();
  expect(page.problem()).toBe('Raison du refus.');
  expect(page.note()).toBe('');
  expect(page.busy()).toEqual([false, false]);
  expect(document.activeElement).toBe(page.code);
  expect(page.signedIn).not.toHaveBeenCalled();
});

it('gives up on a silent server, and still shows the account if the code is accepted late', async () => {
  vi.useFakeTimers();
  const { requests, check } = slowServer();
  const page = mount(check);
  await page.submit();
  await vi.advanceTimersByTimeAsync(CHECK_LIMIT_MS);
  await settle();
  expect(page.problem()).toContain("n'a pas répondu à temps");
  expect(page.busy()).toEqual([false, false]);
  expect(page.signedIn).not.toHaveBeenCalled();

  // Tried again: the first request has used the code up, and the refusal of the second says nothing.
  await page.submit();
  requests[0]!.accept();
  await settle();
  expect(page.signedIn).toHaveBeenCalledTimes(1);
  requests[1]!.refuse();
  await settle();
  expect(page.problem()).toBe('');
  expect(page.busy()).toEqual([false, false]);
});

it('keeps saying that the reader is signed in when the code tried again is refused', async () => {
  vi.useFakeTimers();
  const { requests, check } = slowServer();
  const page = mount(check, vi.fn(() => Promise.reject(new Error('lost'))));
  await page.submit();
  await vi.advanceTimersByTimeAsync(CHECK_LIMIT_MS);
  await settle();
  await page.submit();
  requests[0]!.accept();
  await settle();
  requests[1]!.refuse();
  await settle();
  expect(page.problem()).toContain('Vous êtes connecté');
});

it('does not call a code wrong once it was accepted, while the account is still loading', async () => {
  vi.useFakeTimers();
  const { requests, check } = slowServer();
  let show = (_shown: boolean): void => {};
  const page = mount(check, vi.fn(() => new Promise<boolean>((resolve) => (show = resolve))));
  await page.submit();
  await vi.advanceTimersByTimeAsync(CHECK_LIMIT_MS);
  await settle();
  requests[0]!.accept();
  await settle();
  await page.submit();
  requests[1]!.refuse();
  await settle();
  expect(page.problem()).toBe('');
  expect(page.note()).toBe('Connexion en cours…');
  expect(page.signedIn).toHaveBeenCalledTimes(1);
  show(true);
  await settle();
  expect(page.problem()).toBe('');
  expect(page.busy()).toEqual([false, false]);
});

it('ignores a refusal that comes late', async () => {
  vi.useFakeTimers();
  const { requests, check } = slowServer();
  const page = mount(check);
  await page.submit();
  await vi.advanceTimersByTimeAsync(CHECK_LIMIT_MS);
  await settle();
  requests[0]!.refuse();
  await settle();
  expect(page.problem()).toContain("n'a pas répondu à temps");
});

it.each([
  ['fails', () => Promise.reject(new Error('lost'))],
  ['never ends', () => new Promise<boolean>(() => {})],
])('says that the reader is signed in when showing the account %s', async (_when, show) => {
  vi.useFakeTimers();
  const page = mount(() => Promise.resolve(), vi.fn(show));
  await page.submit();
  await vi.advanceTimersByTimeAsync(CHECK_LIMIT_MS);
  await settle();
  expect(page.problem()).toContain('Vous êtes connecté');
  expect(page.busy()).toEqual([false, false]);
});
