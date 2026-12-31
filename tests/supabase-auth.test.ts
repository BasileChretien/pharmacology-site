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

const signedIn = (id: string) => ({ data: { session: { user: { id, email: `${id}@exemple.fr` } } } });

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

describe('deleting the account', () => {
  it('ends once the server has deleted it, even if the sign-out never does', async () => {
    vi.useFakeTimers();
    rpc.mockResolvedValue({ data: null, error: null });
    logout.mockReturnValue(new Promise(() => {}));
    let done = false;
    void new AuthClient('https://example.test', 'key').deleteAccount().then(() => (done = true));
    await vi.advanceTimersByTimeAsync(3000);
    expect(rpc).toHaveBeenCalledWith('delete_account');
    expect(done).toBe(true);
  });

  it('leaves alone the session of a student who signed in before a late answer', async () => {
    rpc.mockImplementation(async () => {
      session.mockResolvedValue(signedIn('autre'));
      return { data: null, error: null };
    });
    await new AuthClient('https://example.test', 'key').deleteAccount();
    expect(logout).not.toHaveBeenCalled();
  });

  it('keeps the session when the server refuses', async () => {
    rpc.mockResolvedValue({ data: null, error: { message: 'unavailable' } });
    await expect(new AuthClient('https://example.test', 'key').deleteAccount()).rejects.toMatchObject({ kind: 'network' });
    expect(logout).not.toHaveBeenCalled();
  });
});
