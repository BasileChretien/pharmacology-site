// The colour tokens of src/styles/global.css must keep WCAG 2.2 AA contrast in both themes,
// and the two copies of the dark theme (system setting, reader's choice) must stay the same.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const css = readFileSync(join(process.cwd(), 'src', 'styles', 'global.css'), 'utf8');

function tokens(selector: string): Record<string, string> {
  const start = css.indexOf(selector);
  if (start < 0) throw new Error(`No block for ${selector}`);
  const body = css.slice(css.indexOf('{', start) + 1, css.indexOf('}', start));
  return Object.fromEntries(
    [...body.matchAll(/(--[\w-]+):\s*([^;]+);/g)].map((m) => [m[1]!, m[2]!.trim().toLowerCase()]),
  );
}

/** The stylesheet without the block that opens at `opening`: what must hold no motion. */
function withoutBlock(opening: string): string {
  const start = css.indexOf(opening);
  if (start < 0) throw new Error(`No block for ${opening}`);
  let depth = 0;
  for (let i = css.indexOf('{', start); i < css.length; i++) {
    if (css[i] === '{') depth += 1;
    else if (css[i] === '}' && --depth === 0) return css.slice(0, start) + css.slice(i + 1);
  }
  throw new Error(`Block for ${opening} never closes`);
}

function luminance(hex: string): number {
  if (!/^#[0-9a-f]{6}$/.test(hex)) throw new Error(`Not a six-digit colour: ${hex}`);
  const channel = (i: number): number => {
    const v = parseInt(hex.slice(i, i + 2), 16) / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(1) + 0.7152 * channel(3) + 0.0722 * channel(5);
}

function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}

const light = tokens(':root {');
const darkSystem = tokens(":root:not([data-theme='light'])");
const darkChosen = tokens(":root[data-theme='dark']");

/** Text colour on background: at least 4.5:1. */
const TEXT_PAIRS: [string, string][] = [
  ['--ink', '--bg'],
  ['--ink', '--surface'],
  ['--ink', '--surface-2'],
  ['--muted', '--bg'],
  ['--muted', '--surface'],
  ['--muted', '--surface-2'],
  ['--accent', '--bg'],
  ['--accent', '--surface'],
  ['--accent', '--surface-2'],
  ['--accent-strong', '--accent-soft'],
  ['--ink', '--accent-soft'],
  ['--on-accent', '--accent'],
  ['--on-accent', '--accent-strong'],
  ['--warn', '--warn-soft'],
  ['--ink', '--warn-soft'],
  ['--bad', '--surface'],
  ['--bad', '--bad-soft'],
  ['--ink', '--bad-soft'],
  ['--info', '--info-soft'],
  ['--ink', '--info-soft'],
  ['--bg', '--ink'],
];

/** Borders of controls, focus ring, state marks: at least 3:1. */
const UI_PAIRS: [string, string][] = [
  ['--line-strong', '--bg'],
  ['--line-strong', '--surface'],
  ['--focus', '--bg'],
  ['--focus', '--surface'],
  ['--focus', '--accent-soft'],
  ['--warn-line', '--bg'],
  ['--warn-line', '--surface'],
  ['--accent', '--accent-soft'],
  ['--bad', '--bad-soft'],
  ['--info', '--surface'],
];

describe.each([
  ['light', light],
  ['dark', darkChosen],
])('%s theme', (_name, theme) => {
  it.each(TEXT_PAIRS)('%s on %s reads at 4.5:1 or more', (fg, bg) => {
    expect(contrast(theme[fg]!, theme[bg]!)).toBeGreaterThanOrEqual(4.5);
  });

  it.each(UI_PAIRS)('%s against %s shows at 3:1 or more', (fg, bg) => {
    expect(contrast(theme[fg]!, theme[bg]!)).toBeGreaterThanOrEqual(3);
  });
});

describe('dark theme', () => {
  it('is the same whether the system or the reader asks for it', () => {
    expect(darkSystem).toEqual(darkChosen);
    expect(Object.keys(darkChosen).length).toBeGreaterThan(15);
    // The values that are not plain colours are compared too.
    for (const name of ['--shadow', '--m-verre', '--m-ombre']) expect(darkChosen[name]).toBeDefined();
  });
});

describe('motion', () => {
  const GUARD = '@media (prefers-reduced-motion: no-preference)';

  it('runs no animation or transition outside the reduced-motion guard', () => {
    const outside = withoutBlock(GUARD);
    expect(outside.length).toBeLessThan(css.length);
    // Anywhere a declaration can start: a new line, after a brace or a semicolon, with or
    // without a vendor prefix.
    expect(outside).not.toMatch(/(^|[;{\s])(-\w+-)?(animation|transition)[\w-]*\s*:/m);
  });

  it('has a single guard and no endless animation', () => {
    expect(css.split(GUARD).length).toBe(2);
    expect(css).not.toMatch(/infinite/);
  });
});

/** Every rule of the stylesheet whose selector names a mascot, as [selector, declarations]. */
function mascotRules(): [string, string][] {
  return [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)]
    .map((m): [string, string] => [m[1]!.trim(), m[2]!])
    .filter(([selector]) => selector.includes('.mascotte'));
}

describe('mascots', () => {
  it('can be pointed at wherever they appear, so that each one hops', () => {
    expect(mascotRules().length).toBeGreaterThan(5);
    for (const [selector, body] of mascotRules()) {
      expect(body, selector).not.toMatch(/pointer-events:\s*none/);
    }
  });

  it('never sit on top of what surrounds them', () => {
    // A mascot placed out of the flow could cover a button and take its clicks.
    for (const [selector, body] of mascotRules()) {
      expect(body, selector).not.toMatch(/position:\s*(absolute|fixed)/);
    }
  });
});

describe('hidden attribute', () => {
  it('wins over any display the stylesheet gives an element', () => {
    // Buttons are inline-flex: without this rule a hidden button would show.
    expect(css).toMatch(/\[hidden\]\s*\{\s*display:\s*none\s*!important;\s*\}/);
  });
});
