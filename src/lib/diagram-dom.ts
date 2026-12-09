// Wires any diagram's markup to its view function. Browser only.
// The markup carries data-path, data-text, data-attrs and data-show names; the view fills them.
import { sanitizeState, type Control, type DiagramState, type View } from './diagram';

const DESCRIPTION_DELAY_MS = 400;

export function applyView(root: ParentNode, view: View): void {
  for (const element of root.querySelectorAll<SVGPathElement>('[data-path]')) {
    const d = view.paths[element.dataset.path ?? ''];
    if (d !== undefined) element.setAttribute('d', d);
  }
  for (const element of root.querySelectorAll<HTMLElement>('[data-text]')) {
    const text = view.texts[element.dataset.text ?? ''];
    if (text !== undefined) element.textContent = text;
  }
  for (const element of root.querySelectorAll<HTMLElement | SVGElement>('[data-attrs]')) {
    const attributes = view.attrs[element.dataset.attrs ?? ''];
    for (const [name, value] of Object.entries(attributes ?? {})) element.setAttribute(name, String(value));
  }
  for (const input of root.querySelectorAll<HTMLInputElement>('input[data-control]')) {
    // A slider that moves along a list of values reads its real value, not its position.
    const text = view.texts[input.dataset.control ?? ''];
    if (text !== undefined && input.type === 'range') input.setAttribute('aria-valuetext', text);
  }
  for (const element of root.querySelectorAll<HTMLElement | SVGElement>('[data-show]')) {
    const shown = view.shown[element.dataset.show ?? ''];
    if (shown === undefined) continue;
    // SVG elements have no "hidden" property: the attribute works for both.
    element.toggleAttribute('hidden', !shown);
  }
}

function readControls(root: HTMLElement): Record<string, string> {
  const raw: Record<string, string> = {};
  for (const input of root.querySelectorAll<HTMLInputElement>('.controls input[name]')) {
    if (input.type === 'radio' && !input.checked) continue;
    raw[input.dataset.control ?? input.name] = input.value;
  }
  return raw;
}

function writeControls(root: HTMLElement, state: DiagramState): void {
  for (const input of root.querySelectorAll<HTMLInputElement>('.controls input[name]')) {
    const value = String(state[input.dataset.control ?? input.name]);
    if (input.type === 'radio') input.checked = input.value === value;
    else input.value = value;
  }
}

/** Makes one diagram live: controls appear, and every change redraws it. */
export function mountDiagram(
  root: HTMLElement,
  controls: readonly Control[],
  defaults: DiagramState,
  view: (state: DiagramState) => View,
): void {
  const description = root.querySelector<HTMLElement>('[data-description]');
  let timer: ReturnType<typeof setTimeout> | undefined;

  const render = (): void => {
    const result = view(sanitizeState(readControls(root), controls, defaults));
    applyView(root, result);
    // The spoken description waits for the reader to settle on a value.
    clearTimeout(timer);
    timer = setTimeout(() => {
      if (description) description.textContent = result.description;
    }, DESCRIPTION_DELAY_MS);
  };

  root.querySelector('.controls')?.addEventListener('input', render);
  root.querySelector('.reset')?.addEventListener('click', () => {
    writeControls(root, defaults);
    render();
  });
  root.querySelector('.controls')?.removeAttribute('hidden');
  writeControls(root, defaults);
  render();
}
