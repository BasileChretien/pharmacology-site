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
  /** An earlier request was accepted while this one was checked: a refusal of this one says nothing. */
  let acceptedLate = false;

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
      const showing = signedIn();
      if (!(await overWithin(showing, CHECK_LIMIT_MS))) return SIGNED_IN_NOT_SHOWN;
      await showing;
      return null;
    } catch {
      return SIGNED_IN_NOT_SHOWN;
    }
  }

  async function showLate(): Promise<void> {
    acceptedLate = true;
    const failure = await tryShowing();
    problem!.textContent = failure ?? '';
  }

  /** The reason of a failure, or null once the account is on the page. */
  async function trySigningIn(code: string): Promise<string | null> {
    try {
      const request = check(code);
      if (!(await overWithin(request, CHECK_LIMIT_MS))) {
        // A refusal that comes late changes nothing: the reader was told to try again.
        request.then(showLate, () => {});
        return NO_ANSWER_IN_TIME;
      }
      await request;
    } catch (error: unknown) {
      return explain(error);
    }
    return tryShowing();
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
    if (failure !== null && !acceptedLate) refuse(failure);
  }

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    void submit();
  });
}
