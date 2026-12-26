// Reads and writes the progress of the signed-in student on Supabase. Browser only.
// What comes back goes through readCards, which drops what does not look right.
import { readCards } from './progress-store';
import type { Progress } from './srs';
import { SocialError } from './social';
import { AuthClient, check, toError, type Failure } from './supabase-auth';
import { MAX_TRIES, type RemoteProgress, type SyncApi } from './sync';

/** Postgres: a row with this key already exists. */
const ALREADY_THERE = '23505';

/** Postgres: a check of the table refused the row (its size, its number of cards). */
const CHECK_REFUSED = '23514';

/** The server's refusals of a write, each under its own name. */
function writeError(failure: Failure): SocialError {
  if (failure.code === CHECK_REFUSED || failure.message?.includes('progress_too_large')) {
    return new SocialError('progress_too_large');
  }
  return toError(failure);
}

export class SyncClient extends AuthClient implements SyncApi {
  async pull(me: string): Promise<RemoteProgress | null> {
    const row = check(
      await this.supabase.from('progress').select('cards, version').eq('user_id', me).maybeSingle(),
    ) as { cards?: unknown; version?: unknown } | null;
    if (row === null || typeof row.version !== 'number') return null;
    return { cards: readCards(row.cards), version: row.version };
  }

  async push(me: string, cards: Progress, readVersion: number | null): Promise<boolean> {
    if (readVersion === null) {
      const { error } = await this.supabase.from('progress').insert({ user_id: me, cards });
      if (error?.code === ALREADY_THERE) return false;
      if (error) throw writeError(error);
      return true;
    }
    const { data, error } = await this.supabase
      .from('progress')
      .update({ cards })
      .eq('user_id', me)
      .eq('version', readVersion)
      .select('version');
    if (error) throw writeError(error);
    return ((data as unknown[] | null)?.length ?? 0) > 0;
  }

  async erase(me: string): Promise<void> {
    for (let attempt = 0; attempt < MAX_TRIES; attempt += 1) {
      const emptied = check(
        await this.supabase.from('progress').update({ cards: {} }).eq('user_id', me).select('version'),
      ) as unknown[] | null;
      if (emptied && emptied.length > 0) return;
      const { error } = await this.supabase.from('progress').insert({ user_id: me, cards: {} });
      if (!error) return;
      // A late first write created the copy in between: it is emptied in turn.
      if (error.code !== ALREADY_THERE) throw toError(error);
    }
    throw new SocialError('network');
  }
}

/** Null when the site was built without a database: the page then offers no account. */
export function connectSync(url: string | undefined, key: string | undefined): SyncApi | null {
  return url && key ? new SyncClient(url, key) : null;
}
