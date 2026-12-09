// Concentration-effect model for teaching (Hill equation), and what an antagonist does to it.
// Effect is in % of the largest effect the receptor can give; concentrations share one unit.

export interface HillParams {
  /** Plateau of the curve, in %. */
  emax: number;
  /** Concentration giving half of emax. */
  ec50: number;
  /** Hill coefficient: the steepness. */
  hill: number;
}

function requirePositive(value: number, name: string): void {
  if (!Number.isFinite(value) || value <= 0) {
    throw new RangeError(`${name} must be a positive number, got ${value}`);
  }
}

/** E = Emax × C^γ / (EC50^γ + C^γ) */
export function hillEffect(concentration: number, { emax, ec50, hill }: HillParams): number {
  requirePositive(ec50, 'EC50');
  requirePositive(hill, 'Hill coefficient');
  if (!Number.isFinite(emax) || emax < 0) throw new RangeError(`Emax must be 0 or more, got ${emax}`);
  if (concentration <= 0) return 0;
  const powered = concentration ** hill;
  return (emax * powered) / (ec50 ** hill + powered);
}

/** An agonist of intrinsic activity α (0 to 1): the plateau is α times the receptor's maximum. */
export function withIntrinsicActivity(params: HillParams, alpha: number): HillParams {
  if (!(alpha >= 0 && alpha <= 1)) throw new RangeError(`Intrinsic activity must be 0 to 1, got ${alpha}`);
  return { ...params, emax: params.emax * alpha };
}

export type AgonistClass = 'full' | 'partial' | 'antagonist';

export function agonistClass(alpha: number): AgonistClass {
  if (alpha >= 1) return 'full';
  return alpha <= 0 ? 'antagonist' : 'partial';
}

/**
 * Reversible competitive antagonist: "ratio" times more agonist gives the same effect.
 * The curve moves to the right, the plateau stays.
 */
export function withCompetitiveAntagonist(params: HillParams, ratio: number): HillParams {
  if (!(ratio >= 1)) throw new RangeError(`The ratio must be 1 or more, got ${ratio}`);
  return { ...params, ec50: params.ec50 * ratio };
}

/**
 * Irreversible antagonist with no spare receptors: the plateau falls with the share of
 * receptors blocked, and more agonist does not bring it back.
 */
export function withIrreversibleAntagonist(params: HillParams, blockedShare: number): HillParams {
  if (!(blockedShare >= 0 && blockedShare <= 1)) {
    throw new RangeError(`The blocked share must be 0 to 1, got ${blockedShare}`);
  }
  return { ...params, emax: params.emax * (1 - blockedShare) };
}
