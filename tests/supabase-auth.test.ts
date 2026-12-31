// Signing out: the date of the visit is noted before the session that proves it goes.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const calls: string[] = [];
const rpc = vi.fn();
const logout = vi.fn();
const session = vi.fn();

vi.mock('@supabase/supabase-js', () => ({
  createClient: () => ({
    rpc,
    auth: {
      signOut: () => logout(),
      getSession: () => session(),
    },
  }),
}));

const { AuthClient } = await import('../src/lib/supabase-auth');

const signedIn = (id: string) => ({ data: { session: { access_token: `jeton-${id}`, user: { id, email: `${id}@exemple.fr` } } } });

beforeEach(() => {
  calls.length = 0;
  rpc.mockReset();
  session.mockReset().mockImplementation(async () => signedIn('eleve'));
  logout.mockReset().mockImplementation(async () => {
    calls.push('signOut');
    return { error: null };
  });
});

afterEach(() => {
  vi.useRealTimers();
});

describe('signing out', () => {
  it('notes the visit first', async () => {
    rpc.mockImplementation(async (name: string) => {
      calls.push(name);
      return { data: null, error: null };
    });
    await new AuthClient('https://example.test', 'key').signOut();
    expect(calls).toEqual(['note_activity', 'signOut']);
  });

  it('tries once more when the server fails for a moment', async () => {
    vi.useFakeTimers();
    rpc.mockResolvedValueOnce({ data: null, error: { message: 'unavailable' } });
    rpc.mockImplementation(async (name: string) => {
      calls.push(name);
      return { data: null, error: null };
    });
    const done = new AuthClient('https://example.test', 'key').signOut();
    await vi.advanceTimersByTimeAsync(3000);
    await done;
    expect(calls).toEqual(['note_activity', 'signOut']);
  });

  it('goes on when the server does not know the function yet', async () => {
    rpc.mockResolvedValue({ data: null, error: { code: 'PGRST202', message: 'not found' } });
    await new AuthClient('https://example.test', 'key').signOut();
    expect(calls).toEqual(['signOut']);
    expect(rpc).toHaveBeenCalledTimes(1);
  });

  it('does not wait for a server that never answers', async () => {
    vi.useFakeTimers();
    rpc.mockReturnValue(new Promise(() => {}));
    const done = new AuthClient('https://example.test', 'key').signOut();
    await vi.advanceTimersByTimeAsync(3000);
    expect(calls).toEqual(['signOut']);
    await done;
  });

  it('goes on when the call itself breaks', async () => {
    rpc.mockRejectedValue(new Error('offline'));
    await new AuthClient('https://example.test', 'key').signOut();
    expect(calls).toEqual(['signOut']);
    expect(rpc).toHaveBeenCalledTimes(2);
  });
});

/** The answer of the server to the deletion, and the session the request left with. */
function answers(result: () => Promise<unknown>): { proof: () => string | undefined } {
  let proof: string | undefined;
  rpc.mockImplementation(() => ({
    setHeader: (_name: string, value: string) => {
      proof = value;
      return result();
    },
  }));
  return { proof: () => proof };
}

describe('deleting the account', () => {
  it('ends once the server has deleted it, even if the sign-out never does', async () => {
    vi.useFakeTimers();
    answers(async () => ({ data: null, error: null }));
    logout.mockReturnValue(new Promise(() => {}));
    let done = false;
    void new AuthClient('https://example.test', 'key').deleteAccount('eleve').then(() => (done = true));
    await vi.advanceTimersByTimeAsync(3000);
    expect(rpc).toHaveBeenCalledWith('delete_account');
    expect(done).toBe(true);
  });

  it('leaves alone the session of a student who signed in before a late answer', async () => {
    const sent = answers(async () => {
      session.mockResolvedValue(signedIn('autre'));
      return { data: null, error: null };
    });
    await new AuthClient('https://example.test', 'key').deleteAccount('eleve');
    expect(logout).not.toHaveBeenCalled();
    expect(sent.proof()).toBe('Bearer jeton-eleve');
  });

  it('sends nothing when another student is signed in, or nobody', async () => {
    for (const [now, kind] of [
      [signedIn('autre'), 'other_account'],
      [{ data: { session: null } }, 'session_over'],
    ] as const) {
      session.mockResolvedValue(now);
      await expect(new AuthClient('https://example.test', 'key').deleteAccount('eleve')).rejects.toMatchObject({
        kind,
      });
    }
    expect(rpc).not.toHaveBeenCalled();
  });

  it('blames the network, not the student, when an old session cannot be renewed', async () => {
    const remove = () => new AuthClient('https://example.test', 'key').deleteAccount('eleve');
    session.mockResolvedValue({ data: { session: null }, error: { name: 'AuthRetryableFetchError', status: 0 } });
    await expect(remove()).rejects.toMatchObject({ kind: 'network' });
    // Any other error ends the session: refused, too many requests, signed out by another tab.
    for (const status of [400, 429, 409]) {
      session.mockResolvedValue({ data: { session: null }, error: { name: 'AuthApiError', status } });
      await expect(remove()).rejects.toMatchObject({ kind: 'session_over' });
    }
    expect(rpc).not.toHaveBeenCalled();
  });

  it('sends nothing once the page has given up, however late the session comes', async () => {
    const page = new AbortController();
    session.mockImplementation(async () => {
      page.abort();
      return signedIn('eleve');
    });
    const removal = new AuthClient('https://example.test', 'key').deleteAccount('eleve', page.signal);
    await expect(removal).rejects.toMatchObject({ kind: 'network' });
    expect(rpc).not.toHaveBeenCalled();
  });

  it('keeps the session when the server refuses', async () => {
    answers(async () => ({ data: null, error: { message: 'unavailable' } }));
    await expect(new AuthClient('https://example.test', 'key').deleteAccount('eleve')).rejects.toMatchObject({ kind: 'network' });
    expect(logout).not.toHaveBeenCalled();
  });
});
