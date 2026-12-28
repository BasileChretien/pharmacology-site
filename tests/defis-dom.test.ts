// @vitest-environment happy-dom
// Signing out on the duels page, with the markup of the page and a server kept in memory.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it, vi } from 'vitest';
import { DemoClient } from '../src/lib/social-demo';

const client = new DemoClient();
vi.mock('../src/lib/social-supabase', () => ({ connect: () => client }));
const { mountDefis } = await import('../src/lib/defis-dom');

const settle = async (): Promise<void> => {
  for (let i = 0; i < 50; i += 1) await Promise.resolve();
};

/** The page's own markup, without its components and its embedded lessons. */
function markup(): string {
  const page = readFileSync(join(process.cwd(), 'src', 'pages', 'defis', 'index.astro'), 'utf8');
  return page
    .slice(page.indexOf('<div id="defis"'), page.indexOf('</Base>'))
    .replace(/<script[^>]*\/>/, '<script type="application/json" id="defis-lecons">[]</script>')
    .replace(/<[A-Z]\w*[^>]*\/>/g, '');
}

it('says that signing out is in progress, and takes one click only', async () => {
  document.body.innerHTML = markup();
  const root = document.querySelector<HTMLElement>('#defis')!;
  await client.confirmLoginCode('eleve@exemple.fr', '123456');
  await mountDefis(root);
  const button = root.querySelector<HTMLButtonElement>('.deconnexion')!;
  const status = root.querySelector<HTMLElement>('.etat')!;

  let leave = (): void => {};
  const slow = vi.spyOn(client, 'signOut').mockImplementation(() => new Promise((resolve) => (leave = resolve)));
  button.click();
  await settle();
  expect(status.textContent).toBe('Déconnexion en cours…');
  expect(button.disabled).toBe(true);

  slow.mockRestore();
  await client.signOut();
  leave();
  await settle();
  expect(root.querySelector<HTMLElement>('[data-vue="connexion"]')!.hidden).toBe(false);
  expect(status.textContent).toBe('');
  expect(button.disabled).toBe(false);
});

it('asks for the code of the message, and sends none that cannot be one', async () => {
  document.body.innerHTML = markup();
  const root = document.querySelector<HTMLElement>('#defis')!;
  await mountDefis(root);
  const find = <T extends HTMLElement>(selector: string): T => root.querySelector<T>(selector)!;
  const submit = async (form: string): Promise<void> => {
    find(form).dispatchEvent(new Event('submit', { cancelable: true }));
    await settle();
  };
  const confirm = vi.spyOn(client, 'confirmLoginCode');
  find<HTMLInputElement>('[name="email"]').value = 'eleve@exemple.fr';
  await submit('form.envoi');
  expect(find('form.code').hidden).toBe(false);
  expect(find('.envoye').textContent).toContain('Saisissez ici le code');
  await submit('form.code');
  expect(find('.erreur-code').textContent).toContain('Saisissez le code');
  expect(confirm).not.toHaveBeenCalled();
  const code = find<HTMLInputElement>('form.code [name="code"]');
  code.value = '000000';
  await submit('form.code');
  expect(find('.erreur-code').textContent).toContain('faux ou a expiré');
  expect(document.activeElement).toBe(code);
  code.value = '123 456';
  await submit('form.code');
  expect(confirm).toHaveBeenCalledTimes(2);
  expect(find('.erreur-code').textContent).toBe('');
});
