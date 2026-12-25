// Sign-in by e-mail for the pages that have an account (duels, progress sync), on Supabase.
// Browser only. No password exists: a message carries a link and, if its template says so, a one-time code.
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { SocialError } from './social';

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
/** The database does not have the function yet: trying again changes nothing. */
const FUNCTION_MISSING = 'PGRST202';

export class AuthClient {
  protected readonly supabase: SupabaseClient;

  constructor(url: string, key: string) {
    this.supabase = createClient(url, key);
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

  /** Sends a message with a sign-in link (and a one-time code, if its template has one). */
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

  /** Settles after NOTE_LIMIT_MS at most, and never fails. */
  private async noteActivity(): Promise<void> {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const limit = new Promise<void>((resolve) => {
      timer = setTimeout(resolve, NOTE_LIMIT_MS);
    });
    await Promise.race([this.noteWithRetry(), limit]);
    clearTimeout(timer);
  }

  /** Signs this device out; other devices stay signed in. */
  async signOut(): Promise<void> {
    // The session goes, and with it the trace of this visit: the server notes the date first,
    // or the account could pass for unused. A failure or a silent server never keeps the
    // student signed in: on a shared computer, leaving comes first.
    await this.noteActivity();
    const { error } = await this.supabase.auth.signOut({ scope: 'local' });
    if (error) throw toError(error);
  }

  /** Removes the account and everything attached to it on the server. Cannot be undone. */
  async deleteAccount(): Promise<void> {
    check(await this.supabase.rpc('delete_account'));
    await this.supabase.auth.signOut({ scope: 'local' });
  }
}
