// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import { strings } from '../src/i18n';
import { DRILL_KINDS, drillsOf } from '../src/lib/dose-drill';
import { mountDoseDrill } from '../src/lib/dose-drill-dom';

const s = strings.doseDrill;

function mount(ticked: readonly string[]): HTMLElement {
  document.body.innerHTML = `<section><form class="choix">${DRILL_KINDS.map(
    (kind) => `<input type="checkbox" value="${kind}" ${ticked.includes(kind) ? 'checked' : ''}>`,
  ).join('')}<p class="message"></p><button></button></form><div class="serie" hidden></div></section>`;
  const box = document.querySelector<HTMLElement>('section')!;
  mountDoseDrill(box, () => 0);
  return box;
}
const send = (selector: string): boolean =>
  document.querySelector(selector)!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
const fields = (): HTMLInputElement[] => [...document.querySelectorAll<HTMLInputElement>('.prescription input')];
const answer = (values: readonly string[]): void => {
  fields().forEach((input, i) => (input.value = values[i] ?? ''));
  send('.prescription');
};
const right = (kind: 'drip' | 'injection'): string[] => drillsOf(kind)[0]!.steps.map((step) => String(step.expected));

describe('the drill', () => {
  it('asks for at least one kind', () => {
    mount([]);
    send('.choix');
    expect(document.querySelector('.message')!.textContent).toBe(s.chooseOne);
  });

  it('waits for every answer before correcting', () => {
    mount(['drip']);
    send('.choix');
    answer([right('drip')[0]!]);
    expect(document.querySelector('.rappel')!.textContent).toBe(s.answerAll);
    expect(document.querySelector('.suivante')).toBeNull();
  });

  it('names a tenfold error, shows the working, and offers the missed kind again', () => {
    mount(['injection', 'drip']);
    send('.choix');
    answer([String(Number(right('injection')[0]) * 10)]);
    const reply = document.querySelector('.reponse')!;
    expect(reply.textContent).toContain(s.slips['tenfold-high']);
    expect(reply.textContent).toContain('=');
    document.querySelector<HTMLElement>('.suivante')!.click();
    answer(right('drip'));
    document.querySelector<HTMLElement>('.suivante')!.click();
    expect(document.querySelector('.bilan')!.textContent).toBe('1 prescription sans erreur sur 2.');
    expect(document.querySelector('.serie li')!.textContent).toBe(s.kinds.injection.title);
    document.querySelector<HTMLElement>('.actions button')!.click();
    expect(document.querySelector('.prescription h3')!.textContent).toBe(s.kinds.injection.title);
  });

  it('goes back to the choice for a new series', () => {
    mount(['drip']);
    send('.choix');
    answer(right('drip'));
    document.querySelector<HTMLElement>('.suivante')!.click();
    expect(document.querySelector('.serie')!.textContent).toContain(s.allRight);
    document.querySelector<HTMLElement>('.actions button')!.click();
    expect(document.querySelector<HTMLElement>('.choix')!.hidden).toBe(false);
  });
});
