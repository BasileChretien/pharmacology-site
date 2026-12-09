// Dose calculations on fictitious prescriptions: a bar for the whole (an ampoule, a syringe,
// a bag) and, inside it, the part the calculation gives. A teaching tool: it gives no dose.
// Each mode is one calculation of the lesson, and starts on the lesson's worked example.
import type { Strings } from '../i18n';
import { fill, numberFormatter, type Control, type DiagramState, type View } from './diagram';

export type DoseCalcMode = 'volume' | 'weight' | 'percent' | 'dilution' | 'flow' | 'drip' | 'rate';
export const MODES: readonly DoseCalcMode[] = ['volume', 'weight', 'percent', 'dilution', 'flow', 'drip', 'rate'];

/** Drops in one millilitre, by giving set: the three values of the lesson's table. */
export const DROPS_PER_ML = { standard: 20, blood: 15, precise: 60 } as const;
export type GivingSet = keyof typeof DROPS_PER_ML;
const SETS = Object.keys(DROPS_PER_ML) as GivingSet[];

/** Volume that holds the amount of a product "at x %", in mL: x grams in 100 mL. */
export const PERCENT_VOLUME = 100;
/** Largest volume the mode "weight" can give, in mL: the length of its bar. */
export const WEIGHT_BAR = 30;

export const CONTROLS: Record<DoseCalcMode, readonly Control[]> = {
  volume: [
    { kind: 'range', name: 'amount', min: 20, max: 100, step: 10 },
    { kind: 'range', name: 'ampoule', min: 2, max: 20, step: 1 },
    { kind: 'range', name: 'dose', min: 5, max: 20, step: 5 },
  ],
  weight: [
    { kind: 'range', name: 'perKg', min: 1, max: 10, step: 1 },
    { kind: 'range', name: 'weight', min: 6, max: 30, step: 2 },
    { kind: 'range', name: 'strength', min: 10, max: 40, step: 10 },
  ],
  percent: [
    { kind: 'range', name: 'percent', min: 1, max: 10, step: 1 },
    { kind: 'range', name: 'ampoule', min: 5, max: 50, step: 5 },
  ],
  dilution: [
    { kind: 'range', name: 'amount', min: 50, max: 200, step: 50 },
    { kind: 'range', name: 'ampoule', min: 5, max: 20, step: 5 },
    { kind: 'range', name: 'final', min: 30, max: 60, step: 10 },
  ],
  flow: [
    { kind: 'range', name: 'syringe', min: 10, max: 60, step: 10 },
    { kind: 'range', name: 'hours', min: 1, max: 24, step: 1 },
  ],
  drip: [
    { kind: 'choice', name: 'set', options: SETS },
    { kind: 'range', name: 'bag', min: 100, max: 1000, step: 50 },
    { kind: 'range', name: 'hours', min: 1, max: 12, step: 1 },
  ],
  rate: [
    { kind: 'range', name: 'strength', min: 1, max: 5, step: 1 },
    // Multiples of 6 mg/h over 1 to 5 mg/mL: the flow never has more than two decimals.
    { kind: 'range', name: 'perHour', min: 6, max: 30, step: 6 },
    { kind: 'range', name: 'syringe', min: 30, max: 60, step: 10 },
  ],
};

/** The worked examples of the lesson, one per mode. */
export const DEFAULTS: Record<DoseCalcMode, DiagramState> = {
  volume: { amount: 50, ampoule: 10, dose: 20 },
  weight: { perKg: 4, weight: 18, strength: 20 },
  percent: { percent: 5, ampoule: 20 },
  dilution: { amount: 100, ampoule: 10, final: 50 },
  flow: { syringe: 50, hours: 10 },
  drip: { set: 'standard', bag: 500, hours: 4 },
  rate: { strength: 2, perHour: 6, syringe: 50 },
};

export const BAR = { width: 440, height: 104, left: 20, right: 420, top: 28, thickness: 40 };

/** Rounds to a count of decimals, a final 5 going up, whatever the binary form of the value. */
export function roundHalfUp(value: number, digits: number): number {
  const scale = 10 ** digits;
  return Math.round(Number((value * scale).toPrecision(12))) / scale;
}

function positive(value: number, what: string): void {
  if (!(value > 0)) throw new RangeError(`${what} must be positive, got ${value}`);
}

/** Rule of three: the volume that holds the dose, when "amount" is in "volume". */
export function volumeForDose(dose: number, amount: number, volume: number): number {
  positive(amount, 'Amount');
  return (dose * volume) / amount;
}

/** Amount of active product per unit of volume. */
export function concentration(amount: number, volume: number): number {
  positive(volume, 'Volume');
  return amount / volume;
}

export function doseForWeight(perKg: number, weight: number): number {
  return perKg * weight;
}

/** Grams in a volume (mL) of a product at x %: x grams in 100 mL. */
export function gramsAtPercent(percent: number, volume: number): number {
  return (percent * volume) / PERCENT_VOLUME;
}

/** A volume over a time. */
export function flowRate(volume: number, time: number): number {
  positive(time, 'Time');
  return volume / time;
}

export function dropsPerMinute(volume: number, dropsPerMl: number, minutes: number): number {
  positive(minutes, 'Duration');
  return (volume * dropsPerMl) / minutes;
}

interface Result {
  /** Lengths of the bar, in the same unit: the whole and the part inside it. */
  whole: number;
  part: number;
  texts: Record<string, string>;
  values: Record<string, string>;
}

export function doseCalcView(mode: DoseCalcMode, state: DiagramState, t: Strings): View {
  const s = t.doseCalc;
  const format = numberFormatter(t.locale, 2);
  // Results are shown to the hundredth; drops and minutes to the unit.
  const n = (value: number): string => format(roundHalfUp(value, 2));
  const n0 = (value: number): string => format(roundHalfUp(value, 0));
  const unit = (value: string, name: keyof typeof s.units): string => fill(t.units.withUnit, { value, unit: s.units[name] });
  const get = (name: string): number => Number(state[name]);

  const compute = (): Result => {
    if (mode === 'volume') {
      const [amount, ampoule, dose] = [get('amount'), get('ampoule'), get('dose')];
      const c = concentration(amount, ampoule);
      const v = volumeForDose(dose, amount, ampoule);
      return {
        whole: ampoule,
        part: v,
        texts: {
          amount: unit(n(amount), 'mg'),
          ampoule: unit(n(ampoule), 'mL'),
          dose: unit(n(dose), 'mg'),
          outConcentration: unit(n(c), 'mgPerMl'),
          outVolume: unit(n(v), 'mL'),
          barWhole: unit(n(ampoule), 'mL'),
          barPart: unit(n(v), 'mL'),
        },
        values: { amount: n(amount), ampoule: n(ampoule), dose: n(dose), concentration: n(c), volume: n(v) },
      };
    }
    if (mode === 'weight') {
      const [perKg, weight, strength] = [get('perKg'), get('weight'), get('strength')];
      const dose = doseForWeight(perKg, weight);
      const v = volumeForDose(dose, strength, 1);
      return {
        whole: WEIGHT_BAR,
        part: v,
        texts: {
          perKg: unit(n(perKg), 'mgPerKg'),
          weight: unit(n(weight), 'kg'),
          strength: unit(n(strength), 'mgPerMl'),
          outDose: unit(n(dose), 'mg'),
          outVolume: unit(n(v), 'mL'),
          barWhole: unit(n(WEIGHT_BAR), 'mL'),
          barPart: unit(n(v), 'mL'),
        },
        values: { perKg: n(perKg), weight: n(weight), strength: n(strength), dose: n(dose), volume: n(v) },
      };
    }
    if (mode === 'percent') {
      const [percent, ampoule] = [get('percent'), get('ampoule')];
      const grams = gramsAtPercent(percent, ampoule);
      return {
        whole: PERCENT_VOLUME,
        part: ampoule,
        texts: {
          percent: unit(n(percent), 'percent'),
          ampoule: unit(n(ampoule), 'mL'),
          outAmount: unit(n(grams), 'g'),
          barWhole: unit(n(PERCENT_VOLUME), 'mL'),
          barPart: unit(n(ampoule), 'mL'),
        },
        values: { percent: n(percent), ampoule: n(ampoule), grams: n(grams) },
      };
    }
    if (mode === 'dilution') {
      const [amount, ampoule, final] = [get('amount'), get('ampoule'), get('final')];
      const c = concentration(amount, final);
      return {
        whole: final,
        part: ampoule,
        texts: {
          amount: unit(n(amount), 'mg'),
          ampoule: unit(n(ampoule), 'mL'),
          final: unit(n(final), 'mL'),
          outAdded: unit(n(final - ampoule), 'mL'),
          outConcentration: unit(n(c), 'mgPerMl'),
          barWhole: unit(n(final), 'mL'),
          barPart: unit(n(ampoule), 'mL'),
        },
        values: { amount: n(amount), ampoule: n(ampoule), final: n(final), added: n(final - ampoule), concentration: n(c), before: n(concentration(amount, ampoule)) },
      };
    }
    if (mode === 'flow') {
      const [syringe, hours] = [get('syringe'), get('hours')];
      const flow = flowRate(syringe, hours);
      return {
        whole: syringe,
        part: flow,
        texts: {
          syringe: unit(n(syringe), 'mL'),
          hours: unit(n(hours), 'h'),
          outFlow: unit(n(flow), 'mLPerH'),
          barWhole: unit(n(syringe), 'mL'),
          barPart: unit(n(flow), 'mL'),
        },
        values: { syringe: n(syringe), hours: n(hours), flow: n(flow) },
      };
    }
    if (mode === 'drip') {
      const set: GivingSet = SETS.includes(state.set as GivingSet) ? (state.set as GivingSet) : 'standard';
      const [bag, hours] = [get('bag'), get('hours')];
      const minutes = hours * 60;
      const drops = dropsPerMinute(bag, DROPS_PER_ML[set], minutes);
      const perHour = flowRate(bag, hours);
      return {
        whole: bag,
        part: perHour,
        texts: {
          bag: unit(n(bag), 'mL'),
          hours: unit(n(hours), 'h'),
          outMinutes: unit(n0(minutes), 'min'),
          outDrops: fill(s.about, { value: unit(n0(drops), 'dropsPerMin') }),
          barWhole: unit(n(bag), 'mL'),
          barPart: unit(n(perHour), 'mL'),
        },
        values: { bag: n(bag), hours: n(hours), minutes: n0(minutes), perMl: n0(DROPS_PER_ML[set]), drops: n0(drops), set: s.options.set[set] },
      };
    }
    const [strength, perHour, syringe] = [get('strength'), get('perHour'), get('syringe')];
    const flow = volumeForDose(perHour, strength, 1);
    const totalMinutes = roundHalfUp((syringe / flow) * 60, 0);
    const duration = fill(s.duration, { hours: n0(Math.floor(totalMinutes / 60)), minutes: n0(totalMinutes % 60) });
    return {
      whole: syringe,
      part: flow,
      texts: {
        strength: unit(n(strength), 'mgPerMl'),
        perHour: unit(n(perHour), 'mgPerH'),
        syringe: unit(n(syringe), 'mL'),
        outFlow: unit(n(flow), 'mLPerH'),
        outDuration: duration,
        barWhole: unit(n(syringe), 'mL'),
        barPart: unit(n(flow), 'mL'),
      },
      values: { strength: n(strength), perHour: n(perHour), syringe: n(syringe), flow: n(flow), duration },
    };
  };

  const result = compute();
  const share = Math.min(1, result.part / result.whole);
  const span = BAR.right - BAR.left;
  const partWidth = Math.round(share * span * 10) / 10;
  // The label of the part stays inside the picture, whatever the length of the part.
  const labelX = Math.min(BAR.right - 40, Math.max(BAR.left + 40, BAR.left + partWidth));

  return {
    paths: {},
    texts: result.texts,
    attrs: {
      part: { x: BAR.left, y: BAR.top, width: partWidth, height: BAR.thickness },
      partLabel: { x: labelX },
    },
    shown: {},
    description: fill(s.describe[mode], result.values),
  };
}
