// Talks to the friends and duels database (Supabase). Browser only. Everything that comes
// back is read through social.ts, which drops what does not look right.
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
import { AuthClient, check } from './supabase-auth';

/** What Postgres answers when the row is already there. */
const ALREADY_THERE = '23505';

const present = <T>(value: T | null): value is T => value !== null;

export class SocialClient extends AuthClient implements SocialApi {
  async myProfile(me: string): Promise<Profile | null> {
    return readProfile(check(await this.supabase.from('profiles').select('*').eq('id', me).maybeSingle()));
  }

  async createProfile(me: string, parts: PseudonymParts): Promise<void> {
    const result = await this.supabase.from('profiles').insert({ id: me, ...parts });
    // An earlier try went through and its answer was lost: the name on screen is the one to keep.
    if (result.error?.code === ALREADY_THERE) return this.changePseudonym(me, parts);
    check(result);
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

}

/** Null when the site was built without a database: the page then says duels are closed. */
export function connect(url: string | undefined, key: string | undefined): SocialApi | null {
  return url && key ? new SocialClient(url, key) : null;
}
