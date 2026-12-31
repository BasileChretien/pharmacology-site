// A pretend server kept in memory, for trying the duels page in development (/defis/?demo).
// It follows the rules of the real database loosely; the real ones are tested in
// tests/social-sql.test.ts. Nothing here is used by a production build.
import {
  deletionRefusal,
  SocialError,
  type AccountData,
  type Duel,
  type NewDuel,
  type Profile,
  type PseudonymParts,
  type SocialApi,
} from './social';

const ME = 'demo-me';
const FRIEND: Profile = { id: 'demo-friend', noun: 3, adjective: 3 };
const FRIEND_CODE = 'A1B2C3D4E5';
const MY_CODE = '0F9E8D7C6B';

export class DemoClient implements SocialApi {
  private email: string | null = null;
  private profile: Profile | null = null;
  private friendList: Profile[] = [];
  private duelList: Duel[] = [];
  private sentCount = 0;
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
  }

  async signOut(): Promise<void> {
    this.email = null;
    this.listener(null);
  }

  async myProfile(): Promise<Profile | null> {
    return this.profile;
  }

  async createProfile(me: string, parts: PseudonymParts, _signal?: AbortSignal): Promise<void> {
    this.profile = { id: me, ...parts };
  }

  async changePseudonym(me: string, parts: PseudonymParts, _signal?: AbortSignal): Promise<void> {
    this.profile = { id: me, ...parts };
  }

  async myCode(): Promise<string | null> {
    return MY_CODE;
  }

  async friends(): Promise<Profile[]> {
    return this.friendList;
  }

  async addFriend(code: string): Promise<void> {
    if (code === MY_CODE) throw new SocialError('code_own');
    if (code !== FRIEND_CODE) throw new SocialError('code_unknown');
    this.friendList = [FRIEND];
  }

  async removeFriend(): Promise<void> {
    this.friendList = [];
  }

  async duels(): Promise<Duel[]> {
    return this.duelList;
  }

  /**
   * The pretend friend sends the same questions back, and answers every second duel at once:
   * the others stay open, to show the waiting state.
   */
  async sendDuel(me: string, duel: NewDuel): Promise<void> {
    const now = new Date().toISOString();
    const base = { lesson: duel.lesson, track: duel.track, questionIds: duel.questionIds, createdAt: now };
    const guesses = duel.questionIds.map(() => Math.random() < 0.6);
    const answered = this.sentCount++ % 2 === 1;
    const sent: Duel = {
      ...base,
      id: crypto.randomUUID(),
      challenger: me,
      opponent: duel.opponent,
      challengerResults: duel.results,
      opponentResults: answered ? guesses : null,
      answeredAt: answered ? now : null,
    };
    const received: Duel = {
      ...base,
      id: crypto.randomUUID(),
      challenger: duel.opponent,
      opponent: me,
      challengerResults: guesses,
      opponentResults: null,
      answeredAt: null,
    };
    this.duelList = [sent, received, ...this.duelList];
  }

  async answerDuel(duel: string, results: boolean[]): Promise<void> {
    const open = this.duelList.find((other) => other.id === duel && other.opponentResults === null);
    if (!open) throw new SocialError('duel_not_open');
    this.duelList = this.duelList.map((other) =>
      other.id === duel ? { ...other, opponentResults: results, answeredAt: new Date().toISOString() } : other,
    );
  }

  async exportData(): Promise<AccountData | null> {
    if (this.email === null) return null;
    return {
      email: this.email,
      profile: this.profile,
      friendCode: MY_CODE,
      friends: this.friendList,
      duels: this.duelList,
    };
  }

  async deleteAccount(account: string, _signal?: AbortSignal): Promise<void> {
    const refusal = deletionRefusal(account, (await this.currentUser())?.id);
    if (refusal) throw refusal;
    this.email = null;
    this.profile = null;
    this.friendList = [];
    this.duelList = [];
  }
}
