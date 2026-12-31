// The form that asks for a sign-in code, on the review page and on the duels page.
import { EMAIL_INCOMPLETE, isEmail, loginCodeAtHand, loginMessageSent } from './social';
import { overWithin } from './within';

/** How long the form waits for the server before it can be used again. */
export const SEND_LIMIT_MS = 15_000;

const SENDING = 'Envoi du code…';
const NO_ANSWER_IN_TIME =
  "Le serveur n'a pas répondu à temps. Si un message arrive quand même, choisissez « J'ai déjà un code ». Sinon, réessayez.";

export interface SendCodeForm {
  /** Holds the address field, `.suivi-envoi`, the submit button and `.deja-code`. */
  form: HTMLFormElement;
  send: (email: string, returnTo: string) => Promise<void>;
  /** Opens the field of the code, under this sentence. */
  askForCode: (sentence: string) => void;
  /** Why the server refused, in the words of the page. */
  explain: (error: unknown) => string;
}

/**
 * What happens is said beside the field: on a phone, the status line above the form is out of
 * sight. While a message leaves, nothing else can be asked: its answer would empty a code being typed.
 */
export function wireSendCode({ form, send, askForCode, explain }: SendCodeForm): void {
  const input = form.querySelector<HTMLInputElement>('[name="email"]');
  const note = form.querySelector<HTMLElement>('.suivi-envoi');
  if (!input || !note) return;
  const buttons = form.querySelectorAll<HTMLButtonElement>('button');
  let sending = false;

  const setSending = (on: boolean): void => {
    sending = on;
    input.readOnly = on;
    for (const button of buttons) button.disabled = on;
  };
  const refuse = (reason: string): void => {
    note.textContent = reason;
    input.focus();
  };
  const accept = (sentence: string): void => {
    note.textContent = '';
    askForCode(sentence);
  };

  /** The reason of a failure, or null once the message has left. */
  async function trySending(email: string): Promise<string | null> {
    try {
      const request = send(email, `${location.origin}${location.pathname}`);
      if (!(await overWithin(request, SEND_LIMIT_MS))) return NO_ANSWER_IN_TIME;
      await request;
      return null;
    } catch (error: unknown) {
      return explain(error);
    }
  }

  async function submit(): Promise<void> {
    if (sending) return;
    const email = input!.value;
    if (!isEmail(email)) return refuse(EMAIL_INCOMPLETE);
    setSending(true);
    note!.textContent = SENDING;
    const failure = await trySending(email);
    setSending(false);
    if (failure === null) accept(loginMessageSent(email));
    else refuse(failure);
  }

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    void submit();
  });
  // A phone may reload the page while the student reads the message: the code stays usable.
  form.querySelector('.deja-code')?.addEventListener('click', () => {
    if (sending) return;
    if (!isEmail(input.value)) return refuse(EMAIL_INCOMPLETE);
    accept(loginCodeAtHand(input.value));
  });
}
