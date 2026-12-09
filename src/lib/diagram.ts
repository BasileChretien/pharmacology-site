// What every interactive diagram shares: its state, its controls and what it shows.
// A diagram is a pure function from a state to a View; the page only applies the View.
// No wording lives here or in a component: it comes from src/i18n or from the lesson.

export type DiagramState = Record<string, number | string>;

export interface RangeControl {
  kind: 'range';
  name: string;
  min: number;
  max: number;
  step: number;
}

export interface ChoiceControl {
  kind: 'choice';
  name: string;
  options: readonly string[];
}

export type Control = RangeControl | ChoiceControl;

export type Attributes = Record<string, string | number>;

export interface View {
  /** data-path name → the "d" of a path. */
  paths: Record<string, string>;
  /** data-text name → text content. */
  texts: Record<string, string>;
  /** data-attrs name → attributes to set. */
  attrs: Record<string, Attributes>;
  /** data-show name → whether the element is visible. */
  shown: Record<string, boolean>;
  /** The text alternative: what the diagram shows in its current state. */
  description: string;
}

/** Replaces each {name} of a template by its value. An unknown name is an error. */
export function fill(template: string, values: Record<string, string | number> = {}): string {
  return template.replace(/\{(\w+)\}/g, (_match, name: string) => {
    if (!(name in values)) throw new Error(`No value for {${name}} in "${template}"`);
    return String(values[name]);
  });
}

/** Number formatter for a locale: at most "digits" decimals, never a trailing zero. */
export function numberFormatter(locale: string, digits = 1): (value: number) => string {
  const format = new Intl.NumberFormat(locale, { maximumFractionDigits: digits });
  return (value) => format.format(value);
}

/** Like numberFormatter, but keeps a fixed count of significant digits for small values. */
export function significantFormatter(locale: string, digits = 2): (value: number) => string {
  const format = new Intl.NumberFormat(locale, { maximumSignificantDigits: digits });
  return (value) => format.format(value);
}

/** Keeps a control's value inside its range, on its step. */
export function clampToControl(value: number, control: RangeControl): number {
  if (!Number.isFinite(value)) return control.min;
  const bounded = Math.min(control.max, Math.max(control.min, value));
  const steps = Math.round((bounded - control.min) / control.step);
  return Number((control.min + steps * control.step).toFixed(6));
}

/** Reads a state from raw values, falling back to the defaults for anything invalid. */
export function sanitizeState(
  raw: Record<string, string | undefined>,
  controls: readonly Control[],
  defaults: DiagramState,
): DiagramState {
  const state: DiagramState = { ...defaults };
  for (const control of controls) {
    const value = raw[control.name];
    if (value === undefined) continue;
    if (control.kind === 'range') {
      state[control.name] = clampToControl(Number(value), control);
    } else if (control.options.includes(value)) {
      state[control.name] = value;
    }
  }
  return state;
}

/** The "hidden" attribute for markup, on HTML and SVG elements alike. */
export function hiddenUnless(shown: boolean | undefined): object {
  return shown === false ? { hidden: 'hidden' } : {};
}
