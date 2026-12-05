// Wires the sandbox markup (BacASable.astro) to the model. Browser only.
import type { Mode, Regimen } from './pk';
import {
  curvePath,
  DEFAULT_REGIMEN,
  DURATION_HOURS,
  PLOT,
  readouts,
  TARGET_ZONE,
  withLoadingDose,
  xPosition,
  yAxisMax,
  yPosition,
  type ZonePosition,
} from './sandbox';

const SVG_NS = 'http://www.w3.org/2000/svg';
const number = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 1 });
const ZONE_TEXT: Record<ZonePosition, string> = {
  below: 'sous la zone cible',
  inside: 'dans la zone cible',
  above: 'au-dessus de la zone cible',
};

function svgElement(name: string, attributes: Record<string, string | number>): SVGElement {
  const element = document.createElementNS(SVG_NS, name);
  for (const [key, value] of Object.entries(attributes)) element.setAttribute(key, String(value));
  return element;
}

function hours(value: number): string {
  return value >= 48 ? `${number.format(value / 24)} jours` : `${number.format(value)} h`;
}

function drawAxes(svg: SVGSVGElement, yMax: number): void {
  const grid = svg.querySelector('.grid');
  const axes = svg.querySelector('.axes');
  if (!grid || !axes) return;
  grid.replaceChildren();
  axes.replaceChildren();
  const bottom = PLOT.height - PLOT.bottom;

  for (let t = 0; t <= DURATION_HOURS; t += 24) {
    const x = xPosition(t);
    grid.append(svgElement('line', { x1: x, x2: x, y1: PLOT.top, y2: bottom }));
    const label = svgElement('text', { x, y: bottom + 16, 'text-anchor': 'middle' });
    label.textContent = `${t} h`;
    axes.append(label);
  }
  for (let i = 0; i <= 4; i += 1) {
    const c = (yMax * i) / 4;
    const y = yPosition(c, yMax);
    grid.append(svgElement('line', { x1: PLOT.left, x2: PLOT.width - PLOT.right, y1: y, y2: y }));
    const label = svgElement('text', { x: PLOT.left - 6, y: y + 4, 'text-anchor': 'end' });
    label.textContent = number.format(c);
    axes.append(label);
  }
  const unit = svgElement('text', { x: PLOT.left, y: PLOT.height - 6 });
  unit.textContent = 'Temps (h) · concentration en mg/L';
  axes.append(unit);
}

function readRegimen(box: HTMLElement): Regimen {
  const value = (name: string): string =>
    box.querySelector<HTMLInputElement | HTMLSelectElement>(`[name="${name}"]`)?.value ?? '';
  const base: Regimen = {
    mode: value('mode') === 'infusion' ? 'infusion' : ('bolus' satisfies Mode),
    cl: Number(value('cl')),
    vd: Number(value('vd')),
    dose: Number(value('dose')),
    interval: Number(value('interval')),
    loadingDose: null,
  };
  const loading = box.querySelector<HTMLInputElement>('[name="loading"]')?.checked ?? false;
  return withLoadingDose(base, loading);
}

function writeControls(box: HTMLElement, regimen: Regimen): void {
  const set = (name: string, value: string): void => {
    const control = box.querySelector<HTMLInputElement | HTMLSelectElement>(`[name="${name}"]`);
    if (control) control.value = value;
  };
  set('cl', String(regimen.cl));
  set('vd', String(regimen.vd));
  set('dose', String(regimen.dose));
  set('interval', String(regimen.interval));
  set('mode', regimen.mode);
  const loading = box.querySelector<HTMLInputElement>('[name="loading"]');
  if (loading) loading.checked = regimen.loadingDose !== null;
}

function render(box: HTMLElement): void {
  const svg = box.querySelector<SVGSVGElement>('svg');
  if (!svg) return;
  const regimen = readRegimen(box);
  const yMax = yAxisMax(regimen, DEFAULT_REGIMEN);
  const out = readouts(regimen);

  drawAxes(svg, yMax);
  const zoneTop = yPosition(TARGET_ZONE.max, yMax);
  const zone = svg.querySelector('.zone');
  zone?.setAttribute('x', String(PLOT.left));
  zone?.setAttribute('y', String(zoneTop));
  zone?.setAttribute('width', String(PLOT.width - PLOT.left - PLOT.right));
  zone?.setAttribute('height', String(yPosition(TARGET_ZONE.min, yMax) - zoneTop));
  svg.querySelector('.reference')?.setAttribute('d', curvePath(DEFAULT_REGIMEN, yMax));
  svg.querySelector('.curve')?.setAttribute('d', curvePath(regimen, yMax));
  const averageY = String(yPosition(out.average, yMax));
  const average = svg.querySelector('.average');
  average?.setAttribute('x1', String(PLOT.left));
  average?.setAttribute('x2', String(PLOT.width - PLOT.right));
  average?.setAttribute('y1', averageY);
  average?.setAttribute('y2', averageY);

  const write = (key: string, text: string): void => {
    const target = box.querySelector(`[data-out="${key}"]`);
    if (target) target.textContent = text;
  };
  write('halfLife', hours(out.halfLife));
  write('average', `${number.format(out.average)} mg/L, ${ZONE_TEXT[out.averageZone]}`);
  write(
    'swing',
    regimen.mode === 'infusion'
      ? 'Pas de fluctuation en perfusion continue'
      : `${number.format(out.peak)} et ${number.format(out.trough)} mg/L`,
  );
  write('plateau', hours(out.plateauTime));

  const label = (name: string, text: string): void => {
    const target = box.querySelector(`output[data-for="${name}"]`);
    if (target) target.textContent = text;
  };
  label('cl', `${number.format(regimen.cl)} L/h`);
  label('vd', `${number.format(regimen.vd)} L`);
  label('dose', `${number.format(regimen.dose)} mg`);
}

function mount(box: HTMLElement): void {
  const correct = Number(box.dataset.correct);
  const body = box.querySelector<HTMLElement>('.body');
  const choices = [...box.querySelectorAll<HTMLButtonElement>('.predict button[data-index]')];
  const feedback = box.querySelector<HTMLElement>('.feedback');
  const verdict = box.querySelector<HTMLElement>('.verdict');
  let predicted: number | null = null;
  let reported = false;

  writeControls(box, DEFAULT_REGIMEN);
  render(box);

  for (const button of choices) {
    button.addEventListener('click', () => {
      predicted = Number(button.dataset.index);
      for (const b of choices) {
        b.disabled = true;
        b.classList.toggle('is-chosen', b === button);
      }
      body?.removeAttribute('inert');
      const consigne = box.querySelector<HTMLElement>('.consigne');
      if (consigne) consigne.hidden = false;
    });
  }

  box.querySelector('.controls')?.addEventListener('input', () => render(box));
  box.querySelector('.reset')?.addEventListener('click', () => {
    writeControls(box, DEFAULT_REGIMEN);
    render(box);
  });
  box.querySelector('.reveal')?.addEventListener('click', () => {
    for (const b of choices) {
      const index = Number(b.dataset.index);
      b.classList.toggle('is-correct', index === correct);
      b.classList.toggle('is-wrong', index === predicted && predicted !== correct);
    }
    if (verdict) {
      const answer = choices[correct]?.textContent?.trim() ?? '';
      verdict.textContent =
        predicted === correct
          ? 'Votre prédiction était juste.'
          : `Votre prédiction n'était pas la bonne. Réponse : ${answer}`;
    }
    if (feedback) feedback.hidden = false;
    if (!reported) {
      reported = true;
      box.dispatchEvent(
        new CustomEvent('verification', { bubbles: true, detail: { correct: predicted === correct } }),
      );
    }
  });
}

export function mountSandboxes(root: ParentNode): void {
  for (const box of root.querySelectorAll<HTMLElement>('section.bac')) mount(box);
}
