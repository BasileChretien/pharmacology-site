// Runs the duels page in the browser: sign-in, pseudonym, friends, and the list of duels.
// The questions of a duel are shown by duel-play-dom.ts.
import { wireCheckCode } from './check-code-dom';
import { DUEL_SIZE, compare, draw, inviteMessage, pendingLabel, eligible, outcomeMessage, resolve, scoreLine, type DuelLesson } from './duel';
import { el, playDuel, recap, scoreboard, type Players } from './duel-play-dom';
import { keepFocusFor } from './focus-dom';
import type { Question } from './schemas';
import { wireSendCode } from './send-code-dom';
import {
  SocialError,
  formatCode,
  linkProblem,
  DELETION_REFUSED,
  refusedDeletion,
  markAnswered,
  normaliseCode,
  pseudonym,
  randomPseudonym,
  sendThen,
  sortDuels,
  type Duel,
  type Profile,
  type PseudonymParts,
  type SocialApi,
  type SocialErrorKind,
} from './social';
import { connect } from './social-supabase';
import { overWithin } from './within';

const FORMER_FRIEND = 'Un ancien ami';
const ERRORS: Record<SocialErrorKind, string> = {
  ...DELETION_REFUSED,
  code_unknown: 'Ce code ne correspond à aucun compte. Vérifiez-le avec votre ami.',
  code_own: "C'est votre propre code : donnez-le à un ami, et saisissez ici le sien.",
  duel_not_open: 'Ce duel a déjà été joué.',
  bad_login_code: 'Ce code de connexion est faux ou a expiré. Demandez-en un nouveau.',
  too_many_attempts: 'Trop de codes inconnus saisis. Vérifiez le code avec votre ami, puis réessayez dans une heure.',
  too_many_requests: 'Trop de demandes en peu de temps. Réessayez dans quelques minutes.',
  // The review page's own: the duels never meet it.
  progress_too_large: "Le serveur a refusé l'enregistrement.",
  network: "Le serveur n'a pas répondu. Vérifiez votre connexion, puis réessayez.",
};
/** How often the list of duels is read again while the student looks at it. */
const RELOAD_EVERY_MS = 60_000;
/** How long a box waits for the server before it gives its buttons back. */
const ANSWER_LIMIT_MS = 15_000;
/** The boxes that say beside their buttons what happens. */
const PSEUDONYM_BOX = '[data-vue="pseudonyme"]';
const DATA_BOX = '.donnees';
const DELETING = 'Suppression en cours…';
const DELETED = 'Compte supprimé.';
const SENT_NOT_SHOWN = "Duel bien envoyé, mais son résultat n'a pas pu être affiché. Il apparaîtra dans vos duels.";
const date = new Intl.DateTimeFormat('fr-FR', { dateStyle: 'long' });

function readLessons(root: ParentNode): DuelLesson[] {
  const data: unknown = JSON.parse(root.querySelector('#defis-lecons')?.textContent ?? '[]');
  return Array.isArray(data) ? (data as DuelLesson[]) : [];
}

function download(name: string, text: string): void {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  link.download = name;
  link.click();
  URL.revokeObjectURL(link.href);
}

class DefisPage {
  private readonly lessons: DuelLesson[];
  private me: { id: string; email: string } | null = null;
  private profile: Profile | null = null;
  private friends = new Map<string, Profile>();
  private duels: Duel[] = [];
  private proposed: PseudonymParts = randomPseudonym(Math.random);
  private opponent: string | null = null;
  private view = 'chargement';
  /** Readings of the server are numbered; those up to `outdated` may no longer fill the page. */
  private started = 0;
  private outdated = 0;
  /** This page is signing the student out, or deleting their account. */
  private leaving = false;
  /** Codes typed here that the server has not answered yet. */
  private codesSent = 0;

  constructor(
    private readonly root: HTMLElement,
    private readonly client: SocialApi,
    private readonly restart: () => void,
  ) {
    this.lessons = readLessons(root);
  }

  private find<T extends HTMLElement = HTMLElement>(selector: string): T {
    const found = this.root.querySelector<T>(selector);
    if (!found) throw new Error(`Missing element: ${selector}`);
    return found;
  }

  private say(message: string): void {
    this.find('.etat').textContent = message;
  }

  /** Shows one view and moves the focus to its title, so that a screen reader announces it. */
  private show(view: string): void {
    this.view = view;
    this.say('');
    if (view !== 'connexion') this.find('.erreur-code').textContent = '';
    for (const section of this.root.querySelectorAll<HTMLElement>('[data-vue]')) {
      section.hidden = section.dataset.vue !== view;
    }
    this.root.querySelector<HTMLElement>(`[data-vue="${view}"] h2`)?.focus();
  }

  /**
   * Runs a call to the server; a failure becomes a sentence instead of a broken page.
   * Answers whether the call went through.
   */
  private async attempt(work: () => Promise<void>): Promise<boolean> {
    try {
      this.say('');
      await work();
      return true;
    } catch (error: unknown) {
      this.say(ERRORS[error instanceof SocialError ? error.kind : 'network']);
      return false;
    }
  }

  /**
   * Sends a finished duel, then shows its result. Answers whether the send went through:
   * only then may the student be offered to send again. If the duel was sent and the
   * result cannot be shown, the student goes back to the list with a sentence saying so.
   */
  private sendDuelThen(send: () => Promise<void>, after: () => Promise<void>): Promise<boolean> {
    this.say('');
    return sendThen(
      send,
      after,
      (error) => this.say(ERRORS[error instanceof SocialError ? error.kind : 'network']),
      () => {
        this.show('accueil');
        this.say(SENT_NOT_SHOWN);
      },
    );
  }

  private nameOf(id: string): string {
    const friend = this.friends.get(id);
    return friend ? pseudonym(friend) : FORMER_FRIEND;
  }

  private lessonOf(slug: string): DuelLesson {
    return (
      this.lessons.find((lesson) => lesson.slug === slug) ?? {
        slug,
        title: 'Leçon retirée',
        drafted: false,
        questions: [],
        sources: [],
      }
    );
  }

  /** A sign-in link that did not work leads to the sign-in form: the page says why. */
  explainLink(problem: string): void {
    if (this.view === 'connexion') this.say(problem);
  }

  /** Decides which view the student should see, from what the server knows. */
  async refresh(): Promise<void> {
    await this.attempt(() => this.load());
  }

  /**
   * The same, for a caller that says itself what went wrong. Signing in starts
   * two readings: one that ends after a newer one, or began before a save, is dropped, failure included.
   * So is one that became `needless`.
   */
  private async load(needless = (): boolean => false): Promise<void> {
    const reading = ++this.started;
    const late = (): boolean => reading <= this.outdated || needless();
    try {
      await this.read(reading, late);
    } catch (error: unknown) {
      if (!late()) throw error;
    }
  }

  private async read(reading: number, late: () => boolean): Promise<void> {
    const me = await this.client.currentUser();
    // Another tab changed the student. Starting afresh leaves nothing of the one before: neither
    // what is on screen, nor a request under way.
    if (this.me && me && this.me.id !== me.id) return this.restart();
    if (late()) return;
    // A deletion that failed is no business of the next student.
    if (me?.id !== this.me?.id) this.find('.suivi-donnees').textContent = '';
    this.me = me;
    if (!this.me) {
      this.outdated = reading;
      return this.show('connexion');
    }
    const profile = await this.client.myProfile(this.me.id);
    if (late()) return;
    this.profile = profile;
    if (!this.profile) {
      this.outdated = reading;
      return this.showPseudonym();
    }
    const [code, friends, duels] = await Promise.all([
      this.client.myCode(),
      this.client.friends(this.me.id),
      this.client.duels(),
    ]);
    if (late()) return;
    this.outdated = reading;
    this.friends = new Map(friends.map((friend) => [friend.id, friend]));
    this.duels = duels;
    this.find('.moi').textContent = pseudonym(this.profile);
    this.find('.mon-code').textContent = code ? formatCode(code) : '';
    this.renderFriends();
    this.renderDuels();
    this.show('accueil');
  }

  private showPseudonym(): void {
    // Once there is a pseudonym, the account is deleted from the main view.
    this.find('.sans-pseudo').hidden = this.profile !== null;
    this.find('.pseudo').textContent = pseudonym(this.proposed);
    this.find('.suivi-pseudo').textContent = '';
    this.show('pseudonyme');
  }

  private renderFriends(): void {
    const friends = [...this.friends.values()];
    this.find('.aucun-ami').hidden = friends.length > 0;
    this.find('.amis').replaceChildren(
      ...friends.map((friend) => {
        const name = pseudonym(friend);
        const challenge = el('button', { type: 'button', class: 'voir', text: 'Défier' });
        challenge.setAttribute('aria-label', `Défier ${name}`);
        challenge.addEventListener('click', () => this.showNewDuel(friend.id));
        const remove = el('button', { type: 'button', text: 'Retirer' });
        remove.setAttribute('aria-label', `Retirer ${name} de mes amis`);
        remove.addEventListener('click', () => void this.removeFriend(friend.id, name));
        return el('li', {}, [el('span', { class: 'nom', text: name }), el('span', { class: 'choices' }, [challenge, remove])]);
      }),
    );
  }

  private duelLine(duel: Duel): HTMLElement {
    const mineToPlay = duel.opponent === this.me?.id && duel.opponentResults === null;
    const other = this.nameOf(duel.challenger === this.me?.id ? duel.opponent : duel.challenger);
    const sentAndOpen = duel.challenger === this.me?.id && duel.opponentResults === null;
    const who = sentAndOpen ? `En attente de ${other}` : other;
    const label = `${who} · ${this.lessonOf(duel.lesson).title} · ${date.format(new Date(duel.createdAt))}`;
    const open = el('button', { type: 'button', text: mineToPlay ? 'Jouer' : 'Voir' });
    if (mineToPlay) open.classList.add('voir');
    open.setAttribute('aria-label', `${mineToPlay ? 'Jouer le duel' : 'Voir le duel'} : ${label}`);
    open.addEventListener('click', () => (mineToPlay ? this.playReceived(duel) : this.showResult(duel)));
    return el('li', {}, [el('span', { class: 'nom', text: label }), open]);
  }

  private renderDuels(): void {
    const sorted = sortDuels(this.duels, this.me?.id ?? '');
    for (const list of ['toPlay', 'waiting', 'finished'] as const) {
      const lines = sorted[list].map((duel) => this.duelLine(duel));
      const empty = el('li', { class: 'meta', text: 'Aucun pour le moment.' });
      this.find(`[data-liste="${list}"]`).replaceChildren(...(lines.length > 0 ? lines : [empty]));
    }
    // A received duel is announced at the top of the page: the site sends no notification.
    const banner = pendingLabel(sorted.toPlay.map((duel) => this.nameOf(duel.challenger)));
    this.find('.invitation').hidden = banner === '';
    if (this.find('.a-jouer').textContent !== banner) this.find('.a-jouer').textContent = banner;
    const first = sorted.toPlay[0];
    this.find<HTMLButtonElement>('.jouer-premier').onclick = first ? () => this.playReceived(first) : null;
  }

  /** Reads the duels again while the list is on screen, so that a new duel or an answer shows up. */
  private async reloadDuels(): Promise<void> {
    if (this.view !== 'accueil' || document.visibilityState !== 'visible' || !this.me) return;
    try {
      this.duels = await this.client.duels();
      this.renderDuels();
      // The list is up to date again: the sentence saying it was not has had its day.
      if (this.find('.etat').textContent === SENT_NOT_SHOWN) this.say('');
    } catch {
      // A missed reload is not worth a message: the next one will do.
    }
  }

  private tellFriend(lessonTitle: string): void {
    const text = inviteMessage(lessonTitle, `${location.origin}${location.pathname}`);
    const copy = (): Promise<void> =>
      navigator.clipboard
        .writeText(text)
        .then(() => this.say('Message copié : collez-le dans la messagerie de votre choix.'))
        .catch(() => this.say(`La copie a échoué. Message à envoyer : ${text}`));
    // The phone's own share sheet when there is one; the student chooses the app and the person.
    if (typeof navigator.share === 'function') void navigator.share({ text }).catch(() => undefined);
    else void copy();
  }

  private async removeFriend(friend: string, name: string): Promise<void> {
    if (!this.me || !window.confirm(`Retirer ${name} de vos amis ?`)) return;
    const me = this.me.id;
    await this.attempt(async () => {
      await this.client.removeFriend(me, friend);
      await this.refresh();
      this.say(`${name} ne fait plus partie de vos amis.`);
    });
  }

  private eligibleCount(): number {
    const lesson = this.lessonOf(this.find<HTMLSelectElement>('#lecon').value);
    const track = document.querySelector<HTMLSelectElement>('#filiere')?.value ?? '';
    return lesson.questions.filter((question) => eligible(question, track)).length;
  }

  private showSize(): void {
    const count = Math.min(this.eligibleCount(), DUEL_SIZE);
    const track = document.querySelector<HTMLSelectElement>('#filiere')?.value ?? '';
    const scope = track === '' ? 'du tronc commun' : 'pour cette filière';
    this.find('.taille').textContent =
      count === 0
        ? `Cette leçon n'a pas de question ${scope}. Choisissez une autre leçon.`
        : `Ce duel aura ${count} question${count > 1 ? 's' : ''} ${scope}.`;
    this.find<HTMLButtonElement>('.lancer button[type="submit"]').disabled = count === 0;
  }

  private showNewDuel(friend: string, lesson?: string): void {
    this.opponent = friend;
    this.find('.adversaire').textContent = this.nameOf(friend);
    if (lesson && this.lessons.some((known) => known.slug === lesson)) {
      this.find<HTMLSelectElement>('#lecon').value = lesson;
    }
    this.showSize();
    this.find('.ordre').textContent =
      `Vous jouez en premier. ${this.nameOf(friend)} jouera ensuite les mêmes questions, à son rythme : ` +
      "le défi l'attendra sur cette page. Le site n'envoie pas de notification.";
    this.show('nouveau');
  }

  private showGame(
    title: string,
    lesson: DuelLesson,
    questions: Question[],
    players: Players,
    done: (results: boolean[]) => Promise<boolean>,
  ): void {
    this.find('.titre-jeu').textContent = title;
    this.find('[data-vue="jeu"] .brouillon').hidden = !lesson.drafted;
    this.show('jeu');
    playDuel(this.find('.questions-du-duel'), questions, lesson, players, done);
  }

  private startNewDuel(): void {
    const opponent = this.opponent;
    const lesson = this.lessonOf(this.find<HTMLSelectElement>('#lecon').value);
    const track = document.querySelector<HTMLSelectElement>('#filiere')?.value ?? '';
    const questionIds = draw(lesson.questions, track, Math.random);
    const questions = resolve(questionIds, lesson.questions).filter((q): q is Question => q !== null);
    if (!this.me || !opponent || questions.length === 0) return;
    const me = this.me.id;
    const players = { friend: this.nameOf(opponent), theirs: null };
    this.showGame(`Duel contre ${players.friend} : ${lesson.title}`, lesson, questions, players, (results) =>
      this.sendDuelThen(
        () => this.client.sendDuel(me, { opponent, lesson: lesson.slug, track, questionIds, results }),
        async () => {
          this.duels = await this.client.duels();
          this.renderDuels();
          const sent = this.duels.find((duel) => duel.challenger === me && duel.opponent === opponent);
          if (sent) this.showResult(sent);
        },
      ),
    );
  }

  private playReceived(duel: Duel): void {
    const lesson = this.lessonOf(duel.lesson);
    const questions = resolve(duel.questionIds, lesson.questions);
    if (questions.some((question) => question === null)) {
      this.say('La leçon a changé depuis ce défi : il ne peut plus être joué. Proposez une revanche à votre ami.');
      return;
    }
    const players = { friend: this.nameOf(duel.challenger), theirs: duel.challengerResults };
    const title = `Défi de ${players.friend} : ${lesson.title}`;
    this.showGame(title, lesson, questions as Question[], players, (results) =>
      this.sendDuelThen(
        () => this.client.answerDuel(duel.id, results),
        async () => {
          // Recorded here first: if the list cannot be read again, the duel must not be offered a second time.
          this.duels = markAnswered(this.duels, duel.id, results, new Date().toISOString());
          this.renderDuels();
          this.duels = await this.client.duels();
          this.renderDuels();
          this.showResult(this.duels.find((other) => other.id === duel.id) ?? duel);
        },
      ),
    );
  }

  private showResult(duel: Duel): void {
    const challenger = duel.challenger === this.me?.id;
    const friendId = challenger ? duel.opponent : duel.challenger;
    const friend = this.nameOf(friendId);
    const lesson = this.lessonOf(duel.lesson);
    const mine = challenger ? duel.challengerResults : (duel.opponentResults ?? []);
    const theirs = challenger ? duel.opponentResults : duel.challengerResults;
    const result = compare(mine, theirs);

    this.find('.titre-resultat').textContent = `Duel avec ${friend} : ${lesson.title}`;
    for (const mascot of this.root.querySelectorAll<HTMLElement>('[data-issue]')) {
      mascot.hidden = mascot.dataset.issue !== result.outcome;
    }
    this.find('.message').textContent = outcomeMessage(result.outcome, friend);
    const theirLine = result.theirs === null ? '' : ` ${friend} : ${scoreLine(result.theirs, result.total)}.`;
    this.find('.scores').textContent = `Vous : ${scoreLine(result.mine, result.total)}.${theirLine}`;
    this.find('[data-vue="resultat"] .brouillon').hidden = !lesson.drafted;
    this.find('.face-a-face').replaceChildren(scoreboard(mine, { friend, theirs }, result.total));
    this.find('.detail').replaceChildren(
      recap(resolve(duel.questionIds, lesson.questions), mine, theirs, friend, lesson),
    );
    this.find<HTMLAnchorElement>('.lien-lecon').href = `${this.root.dataset.base ?? '/'}lecons/${lesson.slug}/`;
    const tell = this.find<HTMLButtonElement>('.prevenir');
    tell.hidden = !(challenger && result.outcome === 'waiting');
    tell.onclick = () => this.tellFriend(lesson.title);
    const rematch = this.find<HTMLButtonElement>('.revanche');
    rematch.hidden = !this.friends.has(friendId);
    rematch.onclick = () => this.showNewDuel(friendId, duel.lesson);
    this.show('resultat');
  }

  /**
   * After a code was accepted. The sign-in announces itself too: once either reading has put the
   * account on the page, the other changes nothing, as the student may be in a duel by then.
   */
  private async showSignedIn(): Promise<boolean> {
    const shown = (): boolean => this.view !== 'connexion';
    if (!shown()) await this.load(shown);
    return this.me !== null;
  }

  private async confirmCode(email: string, code: string): Promise<void> {
    this.say('');
    this.codesSent += 1;
    try {
      await this.client.confirmLoginCode(email, code);
    } finally {
      this.codesSent -= 1;
    }
  }

  /** Someone signed in: here, or in another tab. */
  private readNewStudent(): void {
    if (this.codesSent === 0) return void this.refresh();
    // Most likely by a code typed here: its form reads the account too, and says beside the field
    // what fails. A code still without an answer by then is not what signed them in.
    this.load().catch((error: unknown) => {
      if (this.codesSent > 0) this.say(ERRORS[error instanceof SocialError ? error.kind : 'network']);
    });
  }

  private wireSignIn(): void {
    const send = this.find<HTMLFormElement>('form.envoi');
    const confirm = this.find<HTMLFormElement>('form.code');
    const email = (): string => this.find<HTMLInputElement>('[name="email"]').value;
    const codeInput = this.find<HTMLInputElement>('form.code [name="code"]');
    const codeError = this.find('.erreur-code');
    const askForCode = (sentence: string): void => {
      const sentTo = this.find('.envoye');
      sentTo.textContent = sentence;
      codeInput.value = '';
      codeError.textContent = '';
      this.say('');
      send.hidden = true;
      confirm.hidden = false;
      sentTo.focus();
    };
    const explain = (error: unknown): string => ERRORS[error instanceof SocialError ? error.kind : 'network'];
    wireSendCode({
      form: send,
      send: (address, returnTo) => this.client.sendLoginCode(address, returnTo),
      askForCode,
      explain,
    });
    wireCheckCode({
      form: confirm,
      check: (code) => this.confirmCode(email(), code),
      signedIn: () => this.showSignedIn(),
      explain,
    });
    this.find('.autre-adresse').addEventListener('click', () => {
      confirm.hidden = true;
      send.hidden = false;
      this.find<HTMLInputElement>('[name="email"]').focus();
    });
  }

  /**
   * Runs a call to the server from the buttons of `box`. What happens is said in its note, beside
   * them: on a phone, the status line above the box is easy to miss. The buttons wait.
   * Past the limit, `signal` cancels the request, and the work checks it before it goes on.
   */
  private async fromBox(
    box: string,
    pressed: HTMLElement,
    progress: string,
    work: (signal: AbortSignal) => Promise<void>,
  ): Promise<void> {
    const limit = new AbortController();
    const user = this.me?.id;
    this.outdated = this.started;
    const note = this.find(`${box} [role="status"]`);
    const buttons = this.root.querySelectorAll<HTMLButtonElement>(`${box} button`);
    const giveFocusBack = keepFocusFor(pressed);
    for (const button of buttons) button.disabled = true;
    this.say('');
    note.textContent = progress;
    let failure = '';
    try {
      const running = work(limit.signal);
      if (!(await overWithin(running, ANSWER_LIMIT_MS))) {
        limit.abort();
        this.outdated = this.started;
        throw new SocialError('network');
      }
      await running;
    } catch (error: unknown) {
      failure = ERRORS[error instanceof SocialError ? error.kind : 'network'];
    }
    // Another student may have signed in meanwhile: what failed was not theirs.
    if (this.me?.id !== user) failure = '';
    note.textContent = failure;
    for (const button of buttons) button.disabled = false;
    if (failure) giveFocusBack();
  }

  private wirePseudonym(): void {
    this.find('.relancer').addEventListener('click', () => {
      this.proposed = randomPseudonym(Math.random);
      this.find('.pseudo').textContent = pseudonym(this.proposed);
    });
    const keep = this.find('.garder');
    keep.addEventListener('click', () => {
      if (!this.me) return;
      const me = this.me.id;
      const chosen = this.proposed;
      void this.fromBox(PSEUDONYM_BOX, keep, 'Enregistrement…', async (signal) => {
        // An earlier save may have gone through without its answer: creating again would be refused.
        const profile = this.profile ?? (await this.client.myProfile(me));
        if (signal.aborted) return;
        if (profile) await this.client.changePseudonym(me, chosen, signal);
        else await this.client.createProfile(me, chosen, signal);
        if (!signal.aborted) await this.load();
      });
    });
    this.find('.changer-pseudo').addEventListener('click', () => this.showPseudonym());
  }

  private wireFriends(): void {
    const add = this.find<HTMLFormElement>('form.ajout');
    add.addEventListener('submit', (event) => {
      event.preventDefault();
      const code = normaliseCode(add.querySelector<HTMLInputElement>('input')?.value ?? '');
      if (!code) return this.say('Un code ami compte dix caractères, par exemple A1B2-C3D4-E5.');
      void this.attempt(async () => {
        await this.client.addFriend(code);
        add.reset();
        await this.refresh();
        this.say('Ami ajouté. Vous pouvez le défier.');
      });
    });
    this.find('.copier').addEventListener('click', () => {
      navigator.clipboard
        .writeText(this.find('.mon-code').textContent ?? '')
        .then(() => this.say('Code copié.'))
        .catch(() => this.say('La copie a échoué : sélectionnez le code à la main.'));
    });
  }

  private wireAccount(): void {
    this.find('.exporter').addEventListener('click', () => {
      this.find('.suivi-donnees').textContent = '';
      void this.attempt(async () => {
        const data = await this.client.exportData();
        if (data) download('mes-donnees-defis.json', JSON.stringify(data, null, 2));
      });
    });
    const leave = this.find<HTMLButtonElement>('.deconnexion');
    leave.addEventListener('click', () => {
      leave.disabled = true;
      this.leaving = true;
      void this.attempt(async () => {
        this.say('Déconnexion en cours…');
        await this.client.signOut();
        await this.refresh();
      }).finally(() => {
        leave.disabled = false;
        this.leaving = false;
      });
    });
    // Even late: without its account, the page has only the sign-in form to show.
    const remove = async (user: string, signal: AbortSignal): Promise<void> => {
      this.leaving = true;
      try {
        await this.client.deleteAccount(user, signal);
      } catch (error: unknown) {
        const refusal = refusedDeletion(error);
        if (!refusal) throw error;
        // The box gave up, and said so: the page may be in use by another student since.
        if (signal.aborted) return;
        // The page then starts afresh or shows the sign-in form: a sentence on it would not last.
        window.alert(refusal);
        return this.load();
      } finally {
        this.leaving = false;
      }
      this.find('.suivi-donnees').textContent = '';
      // Unless another student signed in meanwhile: the page is theirs.
      if (this.me && this.me.id !== user) return;
      await this.load();
      this.say(DELETED);
    };
    // The account of the click: another tab may change it while the question waits.
    const askThenRemove = (box: string, button: HTMLElement): void => {
      const user = this.me?.id;
      if (!user) return;
      const sure = window.confirm(
        'Supprimer votre compte, vos amis, vos duels et la progression enregistrée sur le serveur ? Cette action est immédiate et ne peut pas être annulée. La progression de cet appareil est conservée. Le journal des connexions de Supabase, lui, peut garder votre adresse e-mail. Une copie de vos données peut rester dans les sauvegardes de Supabase. Scaleway, qui envoie les codes de connexion, garde aussi votre adresse.',
      );
      if (sure) void this.fromBox(box, button, DELETING, (signal) => remove(user, signal));
    };
    const button = this.find('.donnees .supprimer');
    button.addEventListener('click', () => askThenRemove(DATA_BOX, button));
    const early = this.find('.sans-pseudo .supprimer');
    early.addEventListener('click', () => askThenRemove(PSEUDONYM_BOX, early));
  }

  wire(): void {
    this.wireSignIn();
    this.wirePseudonym();
    this.wireFriends();
    this.wireAccount();
    this.find('form.lancer').addEventListener('submit', (event) => {
      event.preventDefault();
      this.startNewDuel();
    });
    this.find('#lecon').addEventListener('change', () => this.showSize());
    // The track selector saves the choice in its own handler; read it once that has run.
    document.querySelector('#filiere')?.addEventListener('change', () => setTimeout(() => this.showSize(), 0));
    for (const back of this.root.querySelectorAll<HTMLElement>('.retour')) {
      back.addEventListener('click', () => {
        this.show('accueil');
        void this.reloadDuels();
      });
    }
    document.addEventListener('visibilitychange', () => void this.reloadDuels());
    setInterval(() => void this.reloadDuels(), RELOAD_EVERY_MS);
    // Coming back to the tab announces the same student again: that must not interrupt a duel.
    this.client.onSignInChange((userId) => {
      // Signed out by another tab: starting afresh leaves nothing of the student, as in `read`.
      if (userId === null && this.me && !this.leaving) return this.restart();
      if (userId !== (this.me?.id ?? null)) this.readNewStudent();
    });
  }
}

/**
 * In development, /defis/?demo runs the page on a pretend server kept in memory, with one
 * pretend friend: the page can be tried and checked without a database.
 */
async function chooseClient(root: HTMLElement): Promise<SocialApi | null> {
  if (import.meta.env.DEV && new URLSearchParams(location.search).has('demo')) {
    return new (await import('./social-demo')).DemoClient();
  }
  return connect(root.dataset.url, root.dataset.key);
}

/** `restart` reloads the page, for when another tab changed the student. */
export async function mountDefis(root: HTMLElement, restart = (): void => location.reload()): Promise<void> {
  const problem = linkProblem(location.hash);
  const client = await chooseClient(root);
  if (!client) {
    for (const section of root.querySelectorAll<HTMLElement>('[data-vue]')) {
      section.hidden = section.dataset.vue !== 'ferme';
    }
    return;
  }
  const page = new DefisPage(root, client, restart);
  page.wire();
  await page.refresh();
  if (problem) page.explainLink(problem);
}
