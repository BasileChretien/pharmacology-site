// @vitest-environment happy-dom
// Erasing the progress of an account, with the real Supabase library and a stand-in network.
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { SyncClient } from '../src/lib/sync-supabase';

const CONFLICT = { status: 409, body: { code: '23505', message: 'duplicate key' } };
const NO_ROW = { status: 200, body: [] };
const EMPTIED = { status: 200, body: [{ version: 5 }] };
const CREATED = { status: 201, body: null };
const REFUSED = { status: 403, body: { code: '42501', message: 'row-level security' } };

let sent: { method: string; url: URL; body: unknown }[] = [];

function answer(...answers: { status: number; body: unknown }[]): void {
  vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
    sent.push({ method: init.method!, url: new URL(url), body: JSON.parse(String(init.body)) });
    const { status, body } = answers.shift()!;
    return new Response(body === null ? null : JSON.stringify(body), { status });
  });
}

const client = (): SyncClient => new SyncClient('https://essai.supabase.co', 'cle');
const methods = (): string[] => sent.map((request) => request.method);

beforeEach(() => {
  localStorage.clear();
  sent = [];
});
afterEach(() => vi.unstubAllGlobals());

it('empties the copy of the account, whatever its version', async () => {
  answer(EMPTIED);
  await client().erase('eleve');
  expect(methods()).toEqual(['PATCH']);
  expect(sent[0]!.body).toEqual({ cards: {} });
  expect(sent[0]!.url.searchParams.get('user_id')).toBe('eq.eleve');
  expect(sent[0]!.url.searchParams.has('version')).toBe(false);
});

it('leaves an empty copy where there was none, so that a late first write is refused', async () => {
  answer(NO_ROW, CREATED);
  await client().erase('eleve');
  expect(methods()).toEqual(['PATCH', 'POST']);
  expect(sent[1]!.body).toEqual({ user_id: 'eleve', cards: {} });
});

it('empties the copy that a late first write created in between', async () => {
  answer(NO_ROW, CONFLICT, EMPTIED);
  await client().erase('eleve');
  expect(methods()).toEqual(['PATCH', 'POST', 'PATCH']);
});

it('fails when the server refuses, for instance once signed out', async () => {
  answer(NO_ROW, REFUSED);
  await expect(client().erase('eleve')).rejects.toThrow();
});
