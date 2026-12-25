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
