// Saving the pseudonym when an earlier save went through but its answer was lost.
import { beforeEach, expect, it, vi } from 'vitest';

const insert = vi.fn();
const eq = vi.fn();
const update = vi.fn(() => ({ eq }));

vi.mock('@supabase/supabase-js', () => ({
  createClient: () => ({ from: () => ({ insert, update }) }),
}));

const { SocialClient } = await import('../src/lib/social-supabase');
const parts = { noun: 2, adjective: 5 };
const save = (): Promise<void> => new SocialClient('https://example.test', 'key').createProfile('me', parts);

beforeEach(() => {
  insert.mockReset();
  update.mockClear();
  eq.mockReset().mockResolvedValue({ data: null, error: null });
});

it('creates the profile', async () => {
  insert.mockResolvedValue({ data: null, error: null });
  await save();
  expect(insert).toHaveBeenCalledWith({ id: 'me', ...parts });
  expect(update).not.toHaveBeenCalled();
});

it('changes the pseudonym when the profile is already there', async () => {
  insert.mockResolvedValue({ data: null, error: { code: '23505', message: 'duplicate key' } });
  await save();
  expect(update).toHaveBeenCalledWith(parts);
  expect(eq).toHaveBeenCalledWith('id', 'me');
});

it('still reports any other refusal', async () => {
  insert.mockResolvedValue({ data: null, error: { code: '42501', message: 'denied' } });
  await expect(save()).rejects.toMatchObject({ kind: 'network' });
  expect(update).not.toHaveBeenCalled();
});
