// @vitest-environment happy-dom
// Signing out with the real Supabase library, on a network that never answers.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthClient } from '../src/lib/supabase-auth';

const KEY = 'sb-essai-auth-token';
const fetched = vi.fn();

/** A session as the library stores it; expired, it is refreshed before anything else. */
function storeSession(secondsLeft: number): void {
  const session = {
    access_token: 'jeton',
    refresh_token: 'renouvellement',
    token_type: 'bearer',
    expires_in: 3600,
    expires_at: Math.round(Date.now() / 1000) + secondsLeft,
    user: { id: 'eleve', email: 'eleve@exemple.fr' },
  };
  localStorage.setItem(KEY, JSON.stringify(session));
}

beforeEach(() => {
  vi.useFakeTimers();
  localStorage.clear();
  fetched.mockReset();
  fetched.mockReturnValue(new Promise(() => {}));
  vi.stubGlobal('fetch', fetched);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

async function signOut(client: AuthClient): Promise<string> {
  let outcome = 'pending';
  client.signOut().then(
    () => (outcome = 'done'),
    () => (outcome = 'failed'),
  );
  await vi.advanceTimersByTimeAsync(6000);
  return outcome;
}

describe('signing out when the network is frozen', () => {
  it('removes the session of this device', async () => {
    storeSession(3600);
    const client = new AuthClient('https://essai.supabase.co', 'cle');
    expect((await client.currentUser())?.id).toBe('eleve');
    expect(await signOut(client)).toBe('done');
    expect(localStorage.getItem(KEY)).toBeNull();
    expect(await client.currentUser()).toBeNull();
  });

  it('removes it even when the session has to be renewed first', async () => {
    storeSession(3600);
    const client = new AuthClient('https://essai.supabase.co', 'cle');
    await client.currentUser();
    storeSession(-60);
    expect(await signOut(client)).toBe('done');
    expect(localStorage.getItem(KEY)).toBeNull();
    expect(await client.currentUser()).toBeNull();
  });

  it('counts as done when the server refuses the request: the device holds nothing any more', async () => {
    storeSession(3600);
    fetched.mockRejectedValue(new TypeError('offline'));
    const client = new AuthClient('https://essai.supabase.co', 'cle');
    await client.currentUser();
    expect(await signOut(client)).toBe('done');
    expect(localStorage.getItem(KEY)).toBeNull();
  });
});
