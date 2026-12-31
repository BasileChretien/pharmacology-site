// The form that takes the sign-in code, on the review page and on the duels page.
import { isLoginCode, LOGIN_CODE_MISSING } from './social';
import { overWithin } from './within';

/** How long the form waits for each answer of the server before it can be used again. */
export const CHECK_LIMIT_MS = 15_000;

const CHECKING = 'Connexion en cours…';
// The code may have been used up by a request whose answer was lost.
const NO_ANSWER_IN_TIME =
  "Le serveur n'a pas répondu à temps. Réessayez avec le même code ; s'il est refusé, demandez-en un nouveau.";
const SIGNED_IN_NOT_SHOWN = "Vous êtes connecté, mais votre compte n'a pas pu être affiché. Rechargez la page.";

export interface CheckCodeForm {
  /** Holds the field of the code, `.suivi-code`, `.erreur-code` and the buttons. */
  form: HTMLFormElement;
  check: (code: string) => Promise<void>;
  /**
   * Shows the account, and empties `.erreur-code` whenever it does. Also called when the server
   * accepts the code after the form gave up: the account may be on the page already.
   */
  signedIn: () => Promise<void>;
  /** Why the server refused, in the words of the page. */
  explain: (error: unknown) => string;
}

/**
 * What happens is said beside the field: on a phone, the status line above the form is out of
 * sight. While a code is checked nothing else can be asked, as a code works only once.
 */
export function wireCheckCode({ form, check, signedIn, explain }: CheckCodeForm): void {
  const input = form.querySelector<HTMLInputElement>('[name="code"]');
  const note = form.querySelector<HTMLElement>('.suivi-code');
  const problem = form.querySelector<HTMLElement>('.erreur-code');
  if (!input || !note || !problem) return;
  const buttons = form.querySelectorAll<HTMLButtonElement>('button');
  let checking = false;
  /** An earlier request was accepted while this one was checked. */
  let acceptedLate = false;
  /** The last code the server accepted: sent again, it is refused though the reader is signed in. */
  let usedUp: string | null = null;
  let showing: Promise<string | null> | null = null;

  const setChecking = (on: boolean): void => {
    checking = on;
    input.readOnly = on;
    for (const button of buttons) button.disabled = on;
    note.textContent = on ? CHECKING : '';
  };
  const refuse = (reason: string): void => {
    problem.textContent = reason;
    input.focus();
  };

  /** Why the account is not on the page, or null once it is. */
  async function tryShowing(): Promise<string | null> {
    try {
      const request = signedIn();
      if (!(await overWithin(request, CHECK_LIMIT_MS))) return SIGNED_IN_NOT_SHOWN;
      await request;
      return null;
    } catch {
      return SIGNED_IN_NOT_SHOWN;
    }
  }

  /** The same, joining an attempt under way. */
  function showAccount(): Promise<string | null> {
    showing ??= tryShowing().finally(() => {
      showing = null;
    });
    return showing;
  }

  async function showLate(code: string): Promise<void> {
    acceptedLate = true;
    usedUp = code;
    const failure = await showAccount();
    // A code being checked meanwhile speaks for itself when it ends.
    if (!checking) problem!.textContent = failure ?? '';
  }

  /** Why the code was not accepted in time, or null once it is. */
  async function tryChecking(code: string): Promise<string | null> {
    try {
      const request = check(code);
      if (!(await overWithin(request, CHECK_LIMIT_MS))) {
        // A refusal that comes late changes nothing: the reader was told to try again.
        request.then(() => showLate(code), () => {});
        return NO_ANSWER_IN_TIME;
      }
      await request;
      return null;
    } catch (error: unknown) {
      return explain(error);
    }
  }

  /** The reason of a failure, or null once the account is on the page. */
  async function trySigningIn(code: string): Promise<string | null> {
    const refusal = await tryChecking(code);
    if (refusal === null) usedUp = code;
    // Whatever became of this request, the reader is signed in.
    return refusal === null || acceptedLate || code === usedUp ? showAccount() : refusal;
  }

  async function submit(): Promise<void> {
    if (checking) return;
    const code = input!.value;
    if (!isLoginCode(code)) return refuse(LOGIN_CODE_MISSING);
    problem!.textContent = '';
    acceptedLate = false;
    setChecking(true);
    const failure = await trySigningIn(code);
    setChecking(false);
    if (failure !== null) refuse(failure);
  }

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    void submit();
  });
}
