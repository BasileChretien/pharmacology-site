// Which writes of the review progress may still reach the server. A sign-out can leave one
// behind, and what it can still do depends on its kind: the first write of an account creates
// its copy, so it brings back cards erased meanwhile; a later one only replaces the version it
// read, so it does nothing once the copy is gone, unless a new copy reached that version. This page
// waits before it creates one; a copy created by another device in between is not covered.
import { SocialError } from './social';
import type { SyncApi } from './sync';

interface Write {
  user: string;
  /** True when it creates the copy of the account. */
  first: boolean;
  over: Promise<unknown>;
}

export interface WritesUnderWay {
  /** `push` of the server, noted while it runs. */
  push: SyncApi['push'];
  /** Resolves once no first write of this account can create its copy any more. */
  firstOver: (user: string) => Promise<unknown>;
}

/** `onFree` is called once an account whose new copy had to wait may be written again. */
export function trackWrites(api: SyncApi, onFree: () => void): WritesUnderWay {
  const writes = new Set<Write>();

  const pending = (user: string, first: boolean): Promise<unknown>[] =>
    [...writes].filter((write) => write.user === user && write.first === first).map((write) => write.over);

  return {
    push: async (user, cards, readVersion) => {
      const first = readVersion === null;
      const older = first ? pending(user, false) : [];
      if (older.length > 0) {
        // The copy was erased with an update under way: a new copy could reach the version it expects.
        void Promise.allSettled(older).then(onFree);
        throw new SocialError('network');
      }
      const answer = api.push(user, cards, readVersion);
      const write: Write = { user, first, over: answer };
      writes.add(write);
      try {
        return await answer;
      } finally {
        writes.delete(write);
      }
    },
    firstOver: (user) => Promise.allSettled(pending(user, true)),
  };
}
