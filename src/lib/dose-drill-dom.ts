// Runs the dose-calculation drill (DoseDrill.astro): one prescription at a time, corrected
// at once, then a summary. Browser only; holds no wording.
import { strings, type Strings } from '../i18n';
import { fill } from './diagram';
import { DRILL_KINDS, drawDrill, drillText, slipOf, type Drill, type DrillKind, type Random } from './dose-drill';

function element<K extends keyof HTMLElementTagNameMap>(tag: K, className = '', text = ''): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}

export function mountDoseDrill(box: HTMLElement, random: Random = Math.random, t: Strings = strings): void {
  const s = t.doseDrill;
  const form = box.querySelector<HTMLFormElement>('form.choix')!;
  const stage = box.querySelector<HTMLElement>('.serie')!;
  const message = form.querySelector<HTMLElement>('.message')!;
  const kindsTicked = (): DrillKind[] =>
    DRILL_KINDS.filter((kind) => form.querySelector<HTMLInputElement>(`input[value="${kind}"]`)?.checked);

  function run(kinds: readonly DrillKind[]): void {
    const drills = kinds.map((kind) => drawDrill(kind, random));
    const missed: DrillKind[] = [];
    form.hidden = true;
    stage.hidden = false;
    ask(0);

    function ask(position: number): void {
      const drill = drills[position]!;
      const text = drillText(drill, t);
      const sheet = element('form', 'question prescription');
      const heading = element('h3', '', text.title);
      heading.tabIndex = -1;
      sheet.append(
        element('p', 'meta', fill(s.counter, { n: position + 1, total: drills.length })),
        heading,
        element('p', 'ordonnance', text.prescription),
      );
      const fields = text.steps.map((step) => {
        const label = element('label', 'saisie');
        const input = element('input');
        input.type = 'text';
        input.inputMode = 'decimal';
        input.autocomplete = 'off';
        const reply = element('p', 'reponse');
        reply.hidden = true;
        label.append(element('span', '', step.ask), input);
        sheet.append(label, reply);
        return { input, reply, step };
      });
      const status = element('p', 'rappel');
      status.setAttribute('role', 'status');
      const check = element('button', 'btn primary', s.check);
      check.type = 'submit';
      sheet.append(status, check);
      stage.replaceChildren(sheet);
      heading.focus();

      sheet.addEventListener('submit', (event) => {
        event.preventDefault();
        if (check.hidden) return;
        const slips = fields.map(({ input }, i) => slipOf(drill.steps[i]!.expected, input.value));
        const unread = slips.indexOf('unreadable');
        if (unread >= 0) {
          status.textContent = fields[unread]!.input.value.trim() === '' ? s.answerAll : s.slips.unreadable;
          fields[unread]!.input.focus();
          return;
        }
        status.textContent = '';
        correct(
          drill,
          slips.every((slip) => slip === 'right'),
        );
        fields.forEach(({ input, reply, step }, i) => {
          const slip = slips[i]!;
          input.disabled = true;
          reply.hidden = false;
          reply.classList.add(slip === 'right' ? 'juste' : 'fausse');
          const parts =
            slip === 'right' ? [s.slips.right] : [s.slips[slip], fill(s.expected, { value: step.expected })];
          reply.textContent = [...parts, step.solution].join(' ');
        });
        check.hidden = true;
        const last = position === drills.length - 1;
        const next = element('button', 'btn primary suivante', last ? s.finish : s.next);
        next.type = 'button';
        next.addEventListener('click', () => (last ? finish() : ask(position + 1)));
        sheet.append(next);
        next.focus();
      });
    }

    function correct(drill: Drill, right: boolean): void {
      if (!right) missed.push(drill.kind);
    }

    function finish(): void {
      const right = drills.length - missed.length;
      const summary = element(
        'h3',
        'bilan',
        fill(right > 1 ? s.summary : s.summaryOne, {
          right,
          total: drills.length,
        }),
      );
      summary.tabIndex = -1;
      const actions = element('p', 'actions');
      const button = (label: string, action: () => void): HTMLButtonElement => {
        const node = element('button', 'btn', label);
        node.type = 'button';
        node.addEventListener('click', action);
        return node;
      };
      stage.replaceChildren(summary);
      if (missed.length === 0) stage.append(element('p', '', s.allRight));
      else {
        const list = element('ul');
        list.append(...missed.map((kind) => element('li', '', s.kinds[kind].title)));
        stage.append(element('p', '', s.toRedo), list);
        actions.append(button(s.againMissed, () => run(missed)));
      }
      actions.append(
        button(s.again, () => {
          stage.hidden = true;
          form.hidden = false;
          form.querySelector('button')?.focus();
        }),
      );
      stage.append(actions);
      summary.focus();
    }
  }

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const kinds = kindsTicked();
    message.textContent = kinds.length === 0 ? s.chooseOne : '';
    if (kinds.length > 0) run(kinds);
  });
}
