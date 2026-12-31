// A pretend server kept in memory, for trying the account on the review page in
// development (/revision/?demo). The real rules are tested in tests/progress-sql.test.ts.
// Nothing here is used by a production build.
import { deletionRefusal, SocialError } from './social';
import type { Progress } from './srs';
import type { RemoteProgress, SyncApi } from './sync';

const ME = 'demo-me';

export class DemoSyncClient implements SyncApi {
  private email: string | null = null;
  private saved: RemoteProgress | null = null;
  private listener: (userId: string | null) => void = () => undefined;

  async currentUser(): Promise<{ id: string; email: string } | null> {
    return this.email === null ? null : { id: ME, email: this.email };
  }

  onSignInChange(listener: (userId: string | null) => void): void {
    this.listener = listener;
  }

  async sendLoginCode(): Promise<void> {
    // No message is sent: any code is accepted, except 000000.
  }

  async confirmLoginCode(email: string, code: string): Promise<void> {
    if (code.trim() === '000000') throw new SocialError('bad_login_code');
    this.email = email.trim();
    this.listener(ME);
  }

  async signOut(): Promise<void> {
    this.email = null;
    this.listener(null);
  }

  async pull(): Promise<RemoteProgress | null> {
    return this.saved;
  }

  async push(_me: string, cards: Progress, readVersion: number | null): Promise<boolean> {
    if ((this.saved?.version ?? null) !== readVersion) return false;
    this.saved = { cards, version: (readVersion ?? 0) + 1 };
    return true;
  }

  async erase(): Promise<void> {
    this.saved = { cards: {}, version: (this.saved?.version ?? 0) + 1 };
  }

  async deleteAccount(account: string, _signal?: AbortSignal): Promise<void> {
    const refusal = deletionRefusal(account, (await this.currentUser())?.id);
    if (refusal) throw refusal;
    this.saved = null;
    await this.signOut();
  }
}
