// Fictitious prescriptions with dose calculations, drawn at random: the numbers change, the
// method stays. A teaching tool: no product is named and no dose is recommended.
// Holds no wording: every sentence and formula comes from src/i18n.
import type { Strings } from '../i18n';
import { fill, numberFormatter } from './diagram';
import { roundHalfUp } from './dose-calc';
import { parseNumber } from './quiz';

export const DRILL_KINDS = [
  'injection',
  'tablets',
  'child',
  'percent',
  'powder',
  'drip',
  'remaining',
  'units',
  'syringe',
  'microgram',
] as const;
export type DrillKind = (typeof DRILL_KINDS)[number];

type Values = Record<string, number>;

export interface DrillStep {
  /** Name of the step in the strings file. */
  key: string;
  expected: number;
}

export interface Drill {
  kind: DrillKind;
  given: Values;
  steps: DrillStep[];
}

export interface DrillText {
  title: string;
  prescription: string;
  steps: { ask: string; expected: string; solution: string }[];
}

/** Returns a number from 0 (included) to 1 (excluded), like Math.random. */
export type Random = () => number;

const DECIMALS = 2;

/** True when the value is written exactly with that many decimals. */
function isTidy(value: number, decimals: number): boolean {
  return Math.abs(roundHalfUp(value, decimals) - value) < 1e-9;
}

/** Rounding is taught, not the tie: a value too close to a half is never asked. */
function roundsClearly(value: number): boolean {
  return Math.abs((value % 1) - 0.5) > 0.05;
}

function combine(axes: Record<string, readonly number[]>): Values[] {
  return Object.entries(axes).reduce<Values[]>(
    (all, [name, values]) => all.flatMap((one) => values.map((value) => ({ ...one, [name]: value }))),
    [{}],
  );
}

interface Recipe {
  axes: Record<string, readonly number[]>;
  /** The answers in the order they are asked, or null when the numbers do not suit. */
  solve: (v: Record<string, number>) => Record<string, number> | null;
}

const RECIPES: Record<DrillKind, Recipe> = {
  injection: {
    axes: { amount: [20, 40, 50, 80, 100, 200], ampoule: [1, 2], dose: [5, 10, 15, 25, 30, 60, 75, 120, 150] },
    solve: ({ amount, ampoule, dose }) => {
      const volume = (dose! * ampoule!) / amount!;
      return dose! < amount! && volume >= 0.3 && isTidy(volume, 1) ? { volume } : null;
    },
  },
  tablets: {
    axes: {
      grams: [0.75, 1, 1.5, 2, 3],
      intakes: [2, 3, 4],
      strength: [250, 500],
      days: [5, 7, 10],
      box: [12, 16, 20],
    },
    solve: ({ grams, intakes, strength, days, box }) => {
      const perDay = grams! * 1000;
      const perIntake = perDay / intakes!;
      const tablets = perIntake / strength!;
      const total = tablets * intakes! * days!;
      const boxes = Math.ceil(total / box! - 1e-9);
      const suits = isTidy(perIntake, 0) && isTidy(tablets * 2, 0) && isTidy(total, 0) && tablets <= 2 && boxes <= 6;
      return suits ? { perIntake, tablets, total, boxes } : null;
    },
  },
  child: {
    axes: {
      perKg: [15, 20, 30, 40, 50, 60],
      weight: [6, 8, 9, 10, 12, 14, 15, 18, 20, 24],
      intakes: [2, 3, 4],
      strength: [20, 25, 30, 50],
    },
    solve: ({ perKg, weight, intakes, strength }) => {
      const daily = perKg! * weight!;
      const perIntake = daily / intakes!;
      const volume = perIntake / strength!;
      const suits = isTidy(perIntake, 0) && isTidy(volume, 1) && volume >= 1 && volume <= 15;
      return suits ? { daily, perIntake, volume } : null;
    },
  },
  percent: {
    axes: { percent: [5, 10, 15, 20], ampoule: [10, 20], grams: [0.5, 0.75, 1, 1.5, 2, 3] },
    solve: ({ percent, ampoule, grams }) => {
      const inAmpoule = (percent! * ampoule!) / 100;
      const volume = (grams! * 100) / percent!;
      const ampoules = Math.ceil(volume / ampoule! - 1e-9);
      return isTidy(volume, 1) && volume !== ampoule && ampoules <= 3 ? { inAmpoule, volume, ampoules } : null;
    },
  },
  powder: {
    axes: {
      vial: [0.5, 1, 2],
      solvent: [10, 20],
      dose: [150, 200, 300, 400, 600, 750, 800, 1200, 1500],
      bag: [50, 100],
      minutes: [15, 20, 30, 40],
    },
    solve: ({ vial, solvent, dose, bag, minutes }) => {
      const strength = (vial! * 1000) / solvent!;
      const volume = dose! / strength;
      const perHour = (bag! * 60) / minutes!;
      const suits = dose! < vial! * 1000 && isTidy(volume, 1) && isTidy(perHour, 0);
      return suits ? { strength, volume, perHour } : null;
    },
  },
  drip: {
    axes: { bag: [250, 500, 1000], hours: [2, 3, 4, 5, 6, 8, 10, 12, 24] },
    solve: ({ bag, hours }) => {
      const perHour = bag! / hours!;
      const drops = (bag! * 20) / (hours! * 60);
      if (!roundsClearly(perHour) || !roundsClearly(drops) || drops > 60 || drops < 10) return null;
      return { perHour: roundHalfUp(perHour, 0), drops: roundHalfUp(drops, 0) };
    },
  },
  remaining: {
    axes: { bag: [500, 1000], hours: [4, 5, 6, 8, 10], elapsed: [1, 2, 3, 4, 5], pause: [1, 2] },
    solve: ({ bag, hours, elapsed, pause }) => {
      const perHour = bag! / hours!;
      const left = bag! - perHour * elapsed!;
      const newRate = left / (hours! - elapsed! - pause!);
      const suits = hours! > elapsed! + pause! && isTidy(perHour, 0) && isTidy(newRate, 0) && newRate <= 250;
      return suits ? { perHour, left, newRate } : null;
    },
  },
  units: {
    axes: { daily: [9600, 12000, 14400, 15000, 18000, 19200, 21600, 24000], syringe: [24, 48] },
    solve: ({ daily, syringe }) => {
      const drawn = daily! / 5000;
      return isTidy(drawn, 1) || isTidy(drawn, 2) ? { drawn, unitsPerHour: daily! / 24, flow: syringe! / 24 } : null;
    },
  },
  syringe: {
    axes: { amount: [50, 100, 200, 250], ampoule: [5, 10, 20], final: [40, 50], perHour: [2, 4, 5, 6, 8, 10, 12, 20] },
    solve: ({ amount, ampoule, final, perHour }) => {
      const strength = amount! / final!;
      const flow = perHour! / strength;
      const hours = final! / flow;
      const suits =
        isTidy(strength, 1) && isTidy(flow, 1) && isTidy(hours, 0) && flow >= 1 && hours >= 4 && hours <= 24;
      return suits ? { added: final! - ampoule!, strength, flow, hours } : null;
    },
  },
  microgram: {
    axes: {
      perKgMin: [0.1, 0.2, 0.5, 1, 2, 3, 5],
      weight: [50, 60, 70, 75, 80, 90],
      amount: [10, 25, 50, 100, 250],
      final: [50],
    },
    solve: ({ perKgMin, weight, amount, final }) => {
      const mgPerHour = (perKgMin! * weight! * 60) / 1000;
      const strength = amount! / final!;
      const flow = mgPerHour / strength;
      const suits = isTidy(mgPerHour, 2) && isTidy(flow, 1) && flow >= 1 && flow <= 12;
      return suits ? { mgPerHour, strength, flow } : null;
    },
  },
};

/** Every prescription a kind can give. */
export function drillsOf(kind: DrillKind): Drill[] {
  const { axes, solve } = RECIPES[kind];
  return combine(axes).flatMap((given) => {
    const solved = solve(given);
    return solved
      ? [
          {
            kind,
            given,
            steps: Object.entries(solved).map(([key, value]) => ({
              key,
              expected: roundHalfUp(value, DECIMALS),
            })),
          },
        ]
      : [];
  });
}

export function drawDrill(kind: DrillKind, random: Random = Math.random): Drill {
  const all = drillsOf(kind);
  return all[Math.floor(random() * all.length)]!;
}

export function drillText(drill: Drill, t: Strings): DrillText {
  const s = t.doseDrill.kinds[drill.kind];
  const format = numberFormatter(t.locale, DECIMALS);
  const solved = Object.fromEntries(drill.steps.map((step) => [step.key, step.expected]));
  const values = Object.fromEntries(Object.entries({ ...drill.given, ...solved }).map(([k, v]) => [k, format(v)]));
  const steps = s.steps as Record<string, { ask: string; solution: string }>;
  return {
    title: s.title,
    prescription: fill(s.prescription, values),
    steps: drill.steps.map(({ key, expected }) => ({
      ask: fill(steps[key]!.ask, values),
      expected: format(expected),
      solution: fill(steps[key]!.solution, values),
    })),
  };
}

export type Slip = 'right' | 'tenfold-high' | 'tenfold-low' | 'sixty' | 'other' | 'unreadable';

const close = (a: number, b: number): boolean => Math.abs(a - b) <= 0.02 * Math.abs(b);

/** What the answer says about the method: right, a misplaced comma, hours for minutes, or else. */
export function slipOf(expected: number, typed: string): Slip {
  const value = parseNumber(typed);
  if (value === null) return 'unreadable';
  const decimals = isTidy(expected, 0) ? 0 : isTidy(expected, 1) ? 1 : 2;
  const tolerance = decimals === 0 ? 0 : 0.5 * 10 ** -decimals;
  if (Math.abs(value - expected) <= tolerance + 1e-9) return 'right';
  if (value <= 0) return 'other';
  const ratio = value / expected;
  if ([10, 100, 1000].some((power) => close(ratio, power))) return 'tenfold-high';
  if ([10, 100, 1000].some((power) => close(ratio, 1 / power))) return 'tenfold-low';
  return close(ratio, 60) || close(ratio, 1 / 60) ? 'sixty' : 'other';
}
