// Talks to the friends and duels database (Supabase). Browser only. Everything that comes
// back is read through social.ts, which drops what does not look right.
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import {
  SocialError,
  readDuel,
  readProfile,
  type AccountData,
  type Duel,
  type NewDuel,
  type Profile,
  type PseudonymParts,
  type SocialApi,
} from './social';

interface Failure {
  message?: string;
  status?: number;
  code?: string;
}

const SERVER_REASONS = ['code_unknown', 'code_own', 'duel_not_open'] as const;

function toError(failure: Failure): SocialError {
  const reason = SERVER_REASONS.find((kind) => failure.message?.includes(kind));
  if (reason) return new SocialError(reason);
  if (failure.message?.includes('too_many_attempts')) return new SocialError('too_many_attempts');
  if (failure.status === 429 || failure.code === 'over_email_send_rate_limit') {
    return new SocialError('too_many_requests');
  }
  if (failure.code === 'otp_expired' || failure.status === 403) return new SocialError('bad_login_code');
  return new SocialError('network');
}

function check<T>(result: { data: T; error: Failure | null }): T {
  if (result.error) throw toError(result.error);
  return result.data;
}

const present = <T>(value: T | null): value is T => value !== null;

export class SocialClient implements SocialApi {
  private readonly supabase: SupabaseClient;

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

  /** Sends a message with a sign-in link and a one-time code. No password exists. */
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

  async signOut(): Promise<void> {
    await this.supabase.auth.signOut();
  }

  async myProfile(me: string): Promise<Profile | null> {
    return readProfile(check(await this.supabase.from('profiles').select('*').eq('id', me).maybeSingle()));
  }

  async createProfile(me: string, parts: PseudonymParts): Promise<void> {
    check(await this.supabase.from('profiles').insert({ id: me, ...parts }));
  }

  async changePseudonym(me: string, parts: PseudonymParts): Promise<void> {
    check(await this.supabase.from('profiles').update({ ...parts }).eq('id', me));
  }

  async myCode(): Promise<string | null> {
    const row = check(await this.supabase.from('friend_codes').select('code').maybeSingle()) as {
      code?: unknown;
    } | null;
    return typeof row?.code === 'string' ? row.code : null;
  }

  /** The profiles the student may read besides their own: their friends. */
  async friends(me: string): Promise<Profile[]> {
    const rows = check(await this.supabase.from('profiles').select('*').neq('id', me)) as unknown[];
    return rows.map(readProfile).filter(present);
  }

  async addFriend(code: string): Promise<void> {
    // The server answers null for a code nobody has (and counts it), and the friend's id otherwise.
    const friend: unknown = check(await this.supabase.rpc('add_friend', { friend_code: code }));
    if (friend === null) throw new SocialError('code_unknown');
  }

  async removeFriend(me: string, friend: string): Promise<void> {
    const [first, second] = [me, friend].sort() as [string, string];
    check(await this.supabase.from('friendships').delete().eq('user_a', first).eq('user_b', second));
  }

  async duels(): Promise<Duel[]> {
    const rows = check(
      await this.supabase.from('duels').select('*').order('created_at', { ascending: false }).limit(200),
    ) as unknown[];
    return rows.map(readDuel).filter(present);
  }

  async sendDuel(me: string, duel: NewDuel): Promise<void> {
    check(
      await this.supabase.from('duels').insert({
        challenger: me,
        opponent: duel.opponent,
        lesson: duel.lesson,
        track: duel.track,
        question_ids: duel.questionIds,
        challenger_results: duel.results,
      }),
    );
  }

  async answerDuel(duel: string, results: boolean[]): Promise<void> {
    check(await this.supabase.rpc('answer_duel', { duel, results }));
  }

  async exportData(): Promise<AccountData | null> {
    const user = await this.currentUser();
    if (!user) return null;
    const [profile, friendCode, friends, duels] = await Promise.all([
      this.myProfile(user.id),
      this.myCode(),
      this.friends(user.id),
      this.duels(),
    ]);
    return { email: user.email, profile, friendCode, friends, duels };
  }

  /** Removes the account and everything attached to it on the server. Cannot be undone. */
  async deleteAccount(): Promise<void> {
    check(await this.supabase.rpc('delete_account'));
    await this.supabase.auth.signOut({ scope: 'local' });
  }
}

/** Null when the site was built without a database: the page then says duels are closed. */
export function connect(url: string | undefined, key: string | undefined): SocialApi | null {
  return url && key ? new SocialClient(url, key) : null;
}
