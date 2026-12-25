// Signing out: the date of the visit is noted before the session that proves it goes.
import { beforeEach, describe, expect, it, vi } from 'vitest';

const calls: string[] = [];
const rpc = vi.fn();

vi.mock('@supabase/supabase-js', () => ({
  createClient: () => ({
    rpc,
    auth: {
      signOut: async () => {
        calls.push('signOut');
        return { error: null };
      },
    },
  }),
}));

const { AuthClient } = await import('../src/lib/supabase-auth');

beforeEach(() => {
  calls.length = 0;
  rpc.mockReset();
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

  it('goes on when the server does not know the function yet', async () => {
    rpc.mockResolvedValue({ data: null, error: { code: 'PGRST202', message: 'not found' } });
    await new AuthClient('https://example.test', 'key').signOut();
    expect(calls).toEqual(['signOut']);
  });
});
