// A site in another language translates src/i18n and the lessons, nothing else: the diagram
// code must hold no wording, and numbers must follow the locale of the strings file.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { strings, type Strings } from '../src/i18n';
import { DEFAULTS, effectCurveView } from '../src/lib/effect-curve';
import { timeCourseView, DEFAULTS as TIME_DEFAULTS } from '../src/lib/time-course';

const root = process.cwd();
const read = (...parts: string[]): string => readFileSync(join(root, ...parts), 'utf8');

const COMPONENTS = ['DoseDrill', 'FactorDecline', 'SceneHemostasis', 'ScenePain', 'SceneInflammation', 'SceneHeart', 'SceneHeartCare', 'SceneMetabolism', 'SceneMind', 'SceneBrain', 'SceneGerms', 'SceneMicrobes', 'SceneLungsGut', 'SceneBirth', 'SceneSleep', 'SceneImmune', 'SceneCancer', 'SceneTox', 'SceneCare', 'SceneForms', 'SceneEvidence', 'SceneAccess', 'RiskGrid', 'TrialInterval', 'DoseCalc', 'SceneVigilance', 'ScenePrescribing', 'SceneDispensing', 'SceneAdministration', 'SceneCourse', 'Variability', 'CreatinineClearance', 'SceneVariability', 'Bioavailability', 'FirstPass', 'SceneAbsorption', 'Clearance', 'Decline', 'HalfLife', 'Interaction', 'SceneAutonomic', 'DiagramControls', 'DiagramFormula', 'EffectCurve', 'Explorer', 'Partition', 'Scene', 'TimeCourse'];
const MODULES = ['dose-drill', 'dose-drill-dom', 'trial', 'factor-decline', 'scene-shapes', 'dose-calc', 'diagram', 'diagram-dom', 'plot', 'pd', 'pk-oral', 'effect-curve', 'time-course', 'partition', 'decline', 'clearance', 'half-life', 'interaction', 'first-pass', 'bioavailability', 'variability', 'creatinine'];

function withoutComments(source: string): string {
  return source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '').replace(/<!--[\s\S]*?-->/g, '');
}

/** The markup of an Astro file: no frontmatter, no script. */
function template(source: string): string {
  return source.replace(/^---[\s\S]*?\n---/, '').replace(/<script[\s\S]*?<\/script>/g, '');
}

describe('diagram code holds no wording', () => {
  it.each(COMPONENTS)('%s.astro has no text of its own in its markup', (name) => {
    const markup = template(read('src', 'components', `${name}.astro`));
    // A text node: letters between a tag's end and the next tag or expression.
    const texts = [...markup.matchAll(/(?<!=)>([^<>{}]*\p{L}[^<>{}]*)[<{]/gu)].map((m) => m[1]!.trim());
    expect(texts).toEqual([]);
    expect(markup).not.toMatch(/(aria-label|title|alt|placeholder)="[^"{]/);
  });

  it.each([...COMPONENTS.map((n) => ['components', `${n}.astro`]), ...MODULES.map((n) => ['lib', `${n}.ts`])])(
    '%s/%s has no accented letter outside its comments',
    (folder, file) => {
      expect(withoutComments(read('src', folder!, file!))).not.toMatch(/[À-ɏ]/);
    },
  );

  it('formats numbers only through the locale of the strings file', () => {
    for (const name of MODULES) {
      const source = withoutComments(read('src', 'lib', `${name}.ts`));
      expect(source).not.toMatch(/['"][a-z]{2}-[A-Z]{2}['"]/);
      expect(source).not.toMatch(/toFixed\(\d\)\s*[+`]|toLocaleString/);
    }
  });
});

describe('another language', () => {
  // Every text replaced by its own path, and an English locale: what a translated site would load.
  function marked(value: unknown, path: string): unknown {
    if (typeof value === 'string') {
      const names = [...value.matchAll(/\{(\w+)\}/g)].map((m) => `{${m[1]}}`);
      return `[${path}] ${names.join(' ')}`;
    }
    if (Array.isArray(value)) return value.map((v, i) => marked(v, `${path}.${i}`));
    return Object.fromEntries(Object.entries(value as object).map(([k, v]) => [k, marked(v, `${path}.${k}`)]));
  }
  const other = { ...(marked(strings, 't') as Strings), locale: 'en-US' };

  it('shows no French word and writes decimals with a point', () => {
    const view = effectCurveView('shape', { ...DEFAULTS.shape, hill: 1.5 }, other);
    expect(view.description).toContain('[t.effectCurve.describe.shape]');
    expect(view.description).toContain('1.5');
    expect(view.description.replace(/\[t\.[\w.]+\]/g, '')).not.toMatch(/\p{L}/u);
    const time = timeCourseView(TIME_DEFAULTS, other);
    expect(time.description).toMatch(/\[t\.timeCourse\.describe\] 100 1 1\.19 /);
    expect(time.texts.concentration).toBe('[t.units.withUnit] 1.19 [t.units.concentration] ');
  });
});

describe('strings file', () => {
  it('is the only place under src/i18n besides the selector', () => {
    expect(readdirSync(join(root, 'src', 'i18n')).sort()).toEqual(['fr.ts', 'index.ts']);
  });
});

describe('diagram stylesheet', () => {
  const css = read('src', 'styles', 'diagrams.css');

  it('runs no animation outside the reduced-motion guard, and none forever', () => {
    const guard = css.indexOf('@media (prefers-reduced-motion: no-preference)');
    expect(guard).toBeGreaterThan(0);
    expect(css.slice(0, guard)).not.toMatch(/^\s*(animation|transition)[\w-]*:/m);
    expect(css).not.toMatch(/infinite/);
  });

  it('uses the tokens of the site, not colours of its own', () => {
    expect(withoutComments(css)).not.toMatch(/#[0-9a-f]{3,8}\b|rgb\(/i);
    for (const file of readdirSync(join(root, 'src', 'styles')).filter((f) => f.startsWith('scene-'))) {
      expect(withoutComments(read('src', 'styles', file)), file).not.toMatch(/#[0-9a-f]{3,8}\b|rgb\(/i);
    }
  });
});
