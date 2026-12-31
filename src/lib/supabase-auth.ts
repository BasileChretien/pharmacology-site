// Sign-in by e-mail for the pages that have an account (duels, progress sync), on Supabase.
// Browser only. No password exists: a message carries a one-time code (its template is set in Supabase).
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { deletionRefusal, SocialError } from './social';
import { overWithin } from './within';

export interface Failure {
  message?: string;
  status?: number;
  code?: string;
}

const SERVER_REASONS = ['code_unknown', 'code_own', 'duel_not_open'] as const;

export function toError(failure: Failure): SocialError {
  const reason = SERVER_REASONS.find((kind) => failure.message?.includes(kind));
  if (reason) return new SocialError(reason);
  if (failure.message?.includes('too_many_attempts')) return new SocialError('too_many_attempts');
  if (failure.status === 429 || failure.code === 'over_email_send_rate_limit') {
    return new SocialError('too_many_requests');
  }
  if (failure.code === 'otp_expired' || failure.status === 403) return new SocialError('bad_login_code');
  return new SocialError('network');
}

export function check<T>(result: { data: T; error: Failure | null }): T {
  if (result.error) throw toError(result.error);
  return result.data;
}

/** How long signing out waits for the server to note the date of the visit. */
const NOTE_LIMIT_MS = 3000;
/** Pause before the second and last try, when the first one failed. */
const NOTE_RETRY_MS = 500;
/** How long signing out then waits for the library, which may be waiting for the server. */
const SIGN_OUT_LIMIT_MS = 2000;
/** The library's error when the server cannot be reached: it keeps the session. After any other, the session is over. */
const SERVER_UNREACHED = 'AuthRetryableFetchError';
/** The database does not have the function yet: trying again changes nothing. */
const FUNCTION_MISSING = 'PGRST202';

export class AuthClient {
  protected readonly supabase: SupabaseClient;
  /** Where the library keeps the session: its own default name, set here to be sure of it. */
  private readonly sessionName: string;

  constructor(url: string, key: string) {
    this.sessionName = `sb-${new URL(url).hostname.split('.')[0]}-auth-token`;
    this.supabase = createClient(url, key, { auth: { storageKey: this.sessionName } });
  }

  /** The signed-in student, or null. */
  async currentUser(): Promise<{ id: string; email: string } | null> {
    const { data } = await this.supabase.auth.getSession();
    const user = data.session?.user;
    return user ? { id: user.id, email: user.email ?? '' } : null;
  }

  /**
   * Tells the page who is signed in whenever that may have changed. The same student is
   * announced again each time the tab comes back to the front: the page compares ids.
   */
  onSignInChange(listener: (userId: string | null) => void): void {
    this.supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'SIGNED_IN' || event === 'SIGNED_OUT') listener(session?.user.id ?? null);
    });
  }

  /** Sends the sign-in message. `returnTo` serves only a template that also holds a link. */
  async sendLoginCode(email: string, returnTo: string): Promise<void> {
    const { error } = await this.supabase.auth.signInWithOtp({
      email: email.trim(),
      options: { emailRedirectTo: returnTo, shouldCreateUser: true },
    });
    if (error) throw toError(error);
  }

  async confirmLoginCode(email: string, code: string): Promise<void> {
    const { error } = await this.supabase.auth.verifyOtp({
      email: email.trim(),
      token: code.replace(/\s/g, ''),
      type: 'email',
    });
    if (error) throw toError(error);
  }

  /** One try at noting the visit. True when there is no point in trying again. */
  private async tryNote(): Promise<boolean> {
    try {
      const { error } = await this.supabase.rpc('note_activity');
      return !error || error.code === FUNCTION_MISSING;
    } catch {
      return false;
    }
  }

  private async noteWithRetry(): Promise<void> {
    if (await this.tryNote()) return;
    await new Promise((resolve) => setTimeout(resolve, NOTE_RETRY_MS));
    await this.tryNote();
  }

  /**
   * Signs this device out; other devices stay signed in. Takes NOTE_LIMIT_MS and
   * SIGN_OUT_LIMIT_MS at most: on a shared computer, a frozen network must not keep the
   * student signed in. Fails only if the browser refuses to remove the session.
   */
  async signOut(): Promise<void> {
    // The session goes, and with it the trace of this visit: the server notes the date first,
    // or the account could pass for unused.
    await overWithin(this.noteWithRetry(), NOTE_LIMIT_MS);
    await this.endSession();
  }

  private async endSession(): Promise<void> {
    // The library removes the session, then tells the server. An error at that point leaves
    // nothing on the device. It can also wait for the server first, to renew an old session.
    const over = await overWithin(this.supabase.auth.signOut({ scope: 'local' }), SIGN_OUT_LIMIT_MS);
    try {
      localStorage.removeItem(this.sessionName);
    } catch {
      // Storage is blocked: the session was in memory, and gone if the library was done.
      if (!over) throw new SocialError('network');
    }
  }

  /**
   * Removes `account` and everything attached to it on the server. Cannot be undone. The server
   * deletes whoever the request comes from: it leaves with the session checked here, not with
   * the one that another tab may have opened by then.
   */
  async deleteAccount(account: string, signal?: AbortSignal): Promise<void> {
    const { data, error } = await this.supabase.auth.getSession();
    // An old session is renewed first. Without an answer it is still there: only the server is missing.
    if (error?.name === SERVER_UNREACHED) throw toError(error);
    // Renewing the session can outlast the page, which then said that nothing came back.
    if (signal?.aborted) throw new SocialError('network');
    const refusal = deletionRefusal(account, data.session?.user.id);
    if (refusal) throw refusal;
    const proof = `Bearer ${data.session?.access_token}`;
    check(await this.supabase.rpc('delete_account').setHeader('Authorization', proof));
    // A very late answer may find another student signed in: that session is not ours to end.
    let current: string | undefined = account;
    const reading = this.currentUser().then((user) => {
      current = user?.id;
    });
    await overWithin(reading, SIGN_OUT_LIMIT_MS);
    if (current !== undefined && current !== account) return;
    // The account is gone, and the page must say so: neither a frozen network nor a session
    // the browser would not remove changes that. What is left of that session has no account behind it.
    await this.endSession().catch(() => undefined);
  }
}
