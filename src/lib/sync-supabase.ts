// Reads and writes the progress of the signed-in student on Supabase. Browser only.
// What comes back goes through readCards, which drops what does not look right.
import { readCards } from './progress-store';
import type { Progress } from './srs';
import { AuthClient, check, toError } from './supabase-auth';
import type { RemoteProgress, SyncApi } from './sync';

/** Postgres: a row with this key already exists. */
const ALREADY_THERE = '23505';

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
      if (error) throw toError(error);
      return true;
    }
    const written = check(
      await this.supabase
        .from('progress')
        .update({ cards })
        .eq('user_id', me)
        .eq('version', readVersion)
        .select('version'),
    ) as unknown[] | null;
    return (written?.length ?? 0) > 0;
  }

  async erase(me: string): Promise<void> {
    check(await this.supabase.from('progress').delete().eq('user_id', me));
  }
}

/** Null when the site was built without a database: the page then offers no account. */
export function connectSync(url: string | undefined, key: string | undefined): SyncApi | null {
  return url && key ? new SyncClient(url, key) : null;
}
