// Friends and duels as the pages see them: pseudonyms, friend codes, and the reading of
// rows that come from the server. No network here; see social-supabase.ts for that.

/**
 * A pseudonym is two numbers, one per list: the server stores no free text, so there is
 * no name to moderate. Only add words at the END of a list: a stored number must keep
 * its word. Adjectives read the same after a masculine or a feminine noun.
 */
export const NOUNS = [
  'Gélule',
  'Comprimé',
  'Goutte',
  'Fiole',
  'Pipette',
  'Ampoule',
  'Pastille',
  'Sachet',
  'Flacon',
  'Mortier',
  'Pilulier',
  'Capsule',
  'Granule',
  'Tisane',
  'Récepteur',
  'Enzyme',
  'Molécule',
  'Synapse',
  'Neurone',
  'Ligand',
  'Cytochrome',
  'Sirop',
  'Éprouvette',
  'Bécher',
] as const;

export const ADJECTIVES = [
  'intrépide',
  'agile',
  'sage',
  'zen',
  'habile',
  'tenace',
  'calme',
  'fidèle',
  'solide',
  'rapide',
  'lucide',
  'tranquille',
  'optimiste',
  'énergique',
  'magnifique',
  'admirable',
  'aimable',
  'modeste',
  'robuste',
  'stoïque',
  'espiègle',
  'formidable',
  'méthodique',
  'infatigable',
] as const;

const UNKNOWN_PSEUDONYM = 'Étudiant mystère';

export interface PseudonymParts {
  noun: number;
  adjective: number;
}

export interface Profile extends PseudonymParts {
  id: string;
}

export interface Duel {
  id: string;
  challenger: string;
  opponent: string;
  lesson: string;
  track: string;
  questionIds: string[];
  challengerResults: boolean[];
  /** Null until the opponent has played. */
  opponentResults: boolean[] | null;
  createdAt: string;
  answeredAt: string | null;
}

export interface SortedDuels {
  toPlay: Duel[];
  waiting: Duel[];
  finished: Duel[];
}

export function pseudonym({ noun, adjective }: PseudonymParts): string {
  const [first, second] = [NOUNS[noun], ADJECTIVES[adjective]];
  return first && second ? `${first} ${second}` : UNKNOWN_PSEUDONYM;
}

export function randomPseudonym(random: () => number): PseudonymParts {
  return {
    noun: Math.floor(random() * NOUNS.length),
    adjective: Math.floor(random() * ADJECTIVES.length),
  };
}

const CODE = /^[0-9A-F]{10}$/;

/** The code as the server stores it, or null when what was typed cannot be a code. */
export function normaliseCode(typed: string): string | null {
  const code = typed.toUpperCase().replace(/[\s-]/g, '').replace(/O/g, '0');
  return CODE.test(code) ? code : null;
}

export function formatCode(code: string): string {
  return [code.slice(0, 4), code.slice(4, 8), code.slice(8)].join('-');
}

/** A light check before asking the server to send a message; the server has the last word. */
export function isEmail(typed: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(typed.trim());
}

/** Whether the text typed can be the one-time code of a message: Supabase sends 6 to 10 digits. */
export function isLoginCode(typed: string): boolean {
  return /^\d{6,10}$/.test(typed.replace(/\s/g, ''));
}

export const LOGIN_CODE_MISSING = 'Saisissez le code reçu par e-mail : uniquement des chiffres, entre six et dix.';

/** `expired` covers a link used before: the service gives both the same code. */
export type LinkProblem = 'expired' | 'failed';

/** What the address of the page says when a sign-in link leads to it: signed in, why not, or nothing. */
export function linkReturn(hash: string): 'signed-in' | LinkProblem | null {
  const params = new URLSearchParams(hash.replace(/^#/, ''));
  if (params.get('error_code') === 'otp_expired') return 'expired';
  if (params.has('error') || params.has('error_code') || params.has('error_description')) return 'failed';
  return params.has('access_token') ? 'signed-in' : null;
}

const LINK_PROBLEMS: Record<LinkProblem, string> = {
  expired:
    "Ce lien de connexion a expiré ou a déjà servi : il ne fonctionne qu'une fois. Saisissez votre adresse pour recevoir un code.",
  failed: "La connexion par ce lien n'a pas abouti. Réessayez dans quelques minutes, en demandant un code.",
};

/** The sentence for a sign-in link that did not work; undefined on any other visit. */
export function linkProblem(hash: string): string | undefined {
  const back = linkReturn(hash);
  return back === 'expired' || back === 'failed' ? LINK_PROBLEMS[back] : undefined;
}

/**
 * What a page says once the sign-in message has left. The message holds a code and no link: mail
 * filters open links before the student and use them up (docs/supabase-setup.md, section 3a).
 */
export function loginMessageSent(email: string): string {
  return `Un message vient d'être envoyé à ${email.trim()}. Saisissez ici le code qu'il contient. S'il n'arrive pas en quelques minutes, regardez dans les indésirables.`;
}

/** What a page says to a student who already has a code, for example after the page was reloaded. */
export function loginCodeAtHand(email: string): string {
  return `Saisissez ici le dernier code envoyé à ${email.trim()}.`;
}

/** What a page says when the account to delete is no longer the one signed in. */
export const DELETION_REFUSED = {
  other_account:
    "Rien n'a été supprimé : un autre compte est maintenant connecté dans ce navigateur. Reconnectez-vous au vôtre pour le supprimer.",
  // An earlier request may have deleted the account without its answer coming back.
  session_over:
    "Votre connexion a pris fin : cette demande n'a rien supprimé. Si vous aviez déjà demandé la suppression, votre compte n'existe peut-être plus, et vous reconnecter en créerait un nouveau.",
} as const;

export const EMAIL_INCOMPLETE = 'Saisissez une adresse e-mail complète, par exemple prenom@exemple.fr.';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isListOf<T>(value: unknown, check: (item: unknown) => item is T): value is T[] {
  return Array.isArray(value) && value.every(check);
}

const isString = (value: unknown): value is string => typeof value === 'string';
/** A date the page can format: Postgres can also send "infinity", which JavaScript cannot read. */
const isDate = (value: unknown): value is string => isString(value) && !Number.isNaN(Date.parse(value));
const isBoolean = (value: unknown): value is boolean => typeof value === 'boolean';

export function readProfile(row: unknown): Profile | null {
  if (!isRecord(row)) return null;
  const { id, noun, adjective } = row;
  if (!isString(id) || !Number.isInteger(noun) || !Number.isInteger(adjective)) return null;
  return { id, noun: noun as number, adjective: adjective as number };
}

export function readDuel(row: unknown): Duel | null {
  if (!isRecord(row)) return null;
  const { id, challenger, opponent, lesson, track, created_at, answered_at } = row;
  const { question_ids, challenger_results, opponent_results } = row;
  if (![id, challenger, opponent, lesson, track].every(isString) || !isDate(created_at)) return null;
  if (answered_at !== null && !isDate(answered_at)) return null;
  if (!isListOf(question_ids, isString) || !isListOf(challenger_results, isBoolean)) return null;
  if (challenger_results.length !== question_ids.length) return null;
  if (opponent_results !== null) {
    if (!isListOf(opponent_results, isBoolean)) return null;
    if (opponent_results.length !== question_ids.length) return null;
  }
  return {
    id: id as string,
    challenger: challenger as string,
    opponent: opponent as string,
    lesson: lesson as string,
    track: track as string,
    questionIds: question_ids,
    challengerResults: challenger_results,
    opponentResults: opponent_results,
    createdAt: created_at,
    answeredAt: answered_at,
  };
}

/** The list with one duel marked as answered, for when the server could not be read again after the answer. */
export function markAnswered(duels: readonly Duel[], id: string, results: readonly boolean[], now: string): Duel[] {
  return duels.map((duel) => (duel.id === id ? { ...duel, opponentResults: [...results], answeredAt: now } : duel));
}

/** The duels of one player, newest first: to play, sent and not yet answered, finished. */
export function sortDuels(duels: readonly Duel[], me: string): SortedDuels {
  const newestFirst = [...duels].sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
  const open = newestFirst.filter((duel) => duel.opponentResults === null);
  return {
    toPlay: open.filter((duel) => duel.opponent === me),
    waiting: open.filter((duel) => duel.opponent !== me),
    finished: newestFirst.filter((duel) => duel.opponentResults !== null),
  };
}

/** What went wrong, in terms the page can turn into a sentence. */
export type SocialErrorKind =
  | 'code_unknown'
  | 'code_own'
  | 'duel_not_open'
  | 'bad_login_code'
  | 'too_many_requests'
  | 'too_many_attempts'
  | 'progress_too_large'
  | 'other_account'
  | 'session_over'
  | 'network';

export class SocialError extends Error {
  constructor(readonly kind: SocialErrorKind) {
    super(kind);
    this.name = 'SocialError';
  }
}

/** Why `account` is not deleted when `current` is signed in, or null when it is the one. */
export function deletionRefusal(account: string, current: string | undefined): SocialError | null {
  if (current === account) return null;
  return new SocialError(current === undefined ? 'session_over' : 'other_account');
}

/** The sentence for a deletion refused before it was sent; undefined for any other failure. */
export function refusedDeletion(error: unknown): string | undefined {
  if (!(error instanceof SocialError)) return undefined;
  return error.kind === 'other_account' || error.kind === 'session_over' ? DELETION_REFUSED[error.kind] : undefined;
}

export interface NewDuel {
  opponent: string;
  lesson: string;
  track: string;
  questionIds: string[];
  results: boolean[];
}

/** Everything the server holds about the signed-in student, for the "my data" export. */
export interface AccountData {
  email: string;
  profile: Profile | null;
  friendCode: string | null;
  friends: Profile[];
  duels: Duel[];
}

/** What the pages ask of the server. social-supabase.ts answers for real, social-demo.ts for show. */
export interface SocialApi {
  currentUser(): Promise<{ id: string; email: string } | null>;
  onSignInChange(listener: (userId: string | null) => void): void;
  sendLoginCode(email: string, returnTo: string): Promise<void>;
  confirmLoginCode(email: string, code: string): Promise<void>;
  signOut(): Promise<void>;
  myProfile(me: string): Promise<Profile | null>;
  /** `signal` cancels the request: a write not yet received is then never made. */
  createProfile(me: string, parts: PseudonymParts, signal?: AbortSignal): Promise<void>;
  changePseudonym(me: string, parts: PseudonymParts, signal?: AbortSignal): Promise<void>;
  myCode(): Promise<string | null>;
  friends(me: string): Promise<Profile[]>;
  addFriend(code: string): Promise<void>;
  removeFriend(me: string, friend: string): Promise<void>;
  duels(): Promise<Duel[]>;
  sendDuel(me: string, duel: NewDuel): Promise<void>;
  answerDuel(duel: string, results: boolean[]): Promise<void>;
  exportData(): Promise<AccountData | null>;
  /**
   * Deletes `account` and no other: refused when someone else is signed in by then. Not sent
   * once `signal` is aborted; a request already sent goes on, and its answer still counts.
   */
  deleteAccount(account: string, signal?: AbortSignal): Promise<void>;
}

/**
 * Sends something to the server, then does what follows (reading the list again, showing
 * the result). Answers whether the SEND went through, whatever happens afterwards: a page
 * that offered to send again because the list could not be read would write the same
 * duel twice.
 */
export async function sendThen(
  send: () => Promise<void>,
  after: () => Promise<void>,
  onSendFailed: (error: unknown) => void,
  onAfterFailed: (error: unknown) => void,
): Promise<boolean> {
  try {
    await send();
  } catch (error: unknown) {
    onSendFailed(error);
    return false;
  }
  try {
    await after();
  } catch (error: unknown) {
    try {
      onAfterFailed(error);
    } catch {
      // The send went through: no later failure may make the page offer to send again.
    }
  }
  return true;
}
