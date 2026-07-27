/**
 * Cox-Ross-Rubinstein binomial tree pricing for European and American options.
 *
 * The closed-form Black-Scholes model in `black-scholes.ts` cannot value early
 * exercise; this module covers American puts, dividend-paying American calls,
 * and any payoff where exercise timing matters.
 *
 * Inputs follow the same convention as `BSInputs`:
 *   S: spot, K: strike, T: years to expiry, r: risk-free rate,
 *   sigma: volatility, q: continuous dividend yield (default 0).
 */

import type { BSInputs, Greeks, OptionType } from './black-scholes';

export interface BinomialOptions {
  /** Number of time steps in the tree (default 500). Higher = more accurate, slower. */
  steps?: number;
  /** Exercise style. Default 'european'. */
  exercise?: 'european' | 'american';
}

interface TreeResult {
  price: number;
  /** Node values at time step 1 and 2, used for tree Greeks. */
  level1: [number, number];
  level2: [number, number, number];
  dt: number;
  u: number;
  d: number;
}

function validate({ S, K, T, sigma }: BSInputs, steps: number): void {
  if (!Number.isFinite(S) || S <= 0) throw new Error('binomial: S must be positive');
  if (!Number.isFinite(K) || K <= 0) throw new Error('binomial: K must be positive');
  if (!Number.isFinite(T) || T < 0) throw new Error('binomial: T must be non-negative');
  if (!Number.isFinite(sigma) || sigma < 0) throw new Error('binomial: sigma must be non-negative');
  // >= 3 so the tree always contains the step-1 and step-2 nodes used for Greeks.
  if (!Number.isInteger(steps) || steps < 3) throw new Error('binomial: steps must be an integer >= 3');
}

function buildTree(inputs: BSInputs, type: OptionType, options: BinomialOptions): TreeResult {
  const { S, K, T, r, sigma, q = 0 } = inputs;
  const steps = options.steps ?? 500;
  const american = options.exercise === 'american';
  validate(inputs, steps);

  const intrinsic = (spot: number): number =>
    type === 'call' ? Math.max(spot - K, 0) : Math.max(K - spot, 0);

  const dt = T / steps;
  const u = sigma > 0 && dt > 0 ? Math.exp(sigma * Math.sqrt(dt)) : 1 + 1e-12;
  const d = 1 / u;
  const disc = Math.exp(-r * dt);
  // Risk-neutral probability; clamped so degenerate inputs cannot produce negative weights.
  const p = Math.min(Math.max((Math.exp((r - q) * dt) - d) / (u - d), 0), 1);

  // Terminal payoffs: values[j] is the node with j up-moves.
  const values: number[] = new Array(steps + 1);
  for (let j = 0; j <= steps; j++) {
    values[j] = intrinsic(S * Math.pow(u, j) * Math.pow(d, steps - j));
  }

  let level2: [number, number, number] = [values[0], values[0], values[0]];
  let level1: [number, number] = [values[0], values[0]];

  for (let i = steps - 1; i >= 0; i--) {
    for (let j = 0; j <= i; j++) {
      const continuation = disc * (p * values[j + 1] + (1 - p) * values[j]);
      if (american) {
        const spot = S * Math.pow(u, j) * Math.pow(d, i - j);
        values[j] = Math.max(continuation, intrinsic(spot));
      } else {
        values[j] = continuation;
      }
    }
    if (i === 2) level2 = [values[0], values[1], values[2]];
    if (i === 1) level1 = [values[0], values[1]];
  }

  return { price: values[0], level1, level2, dt, u, d };
}

/** Binomial (CRR) price for a European or American option. */
export function binomialPrice(
  inputs: BSInputs,
  type: OptionType,
  options: BinomialOptions = {},
): number {
  if (inputs.T <= 0) {
    return type === 'call'
      ? Math.max(inputs.S - inputs.K, 0)
      : Math.max(inputs.K - inputs.S, 0);
  }
  return buildTree(inputs, type, options).price;
}

/**
 * Greeks from the binomial tree.
 *
 * Delta, gamma and theta come from the tree nodes directly; vega and rho are
 * central finite differences (1% vol bump, 1bp rate bump).
 */
export function binomialGreeks(
  inputs: BSInputs,
  type: OptionType,
  options: BinomialOptions = {},
): Greeks {
  if (inputs.T <= 0 || inputs.sigma <= 0) {
    return { delta: 0, gamma: 0, theta: 0, vega: 0, rho: 0 };
  }
  const { S } = inputs;
  const tree = buildTree(inputs, type, options);
  const { level1, level2, dt, u, d } = tree;

  const sUp = S * u;
  const sDown = S * d;
  const delta = (level1[1] - level1[0]) / (sUp - sDown);

  const sUpUp = S * u * u;
  const sDownDown = S * d * d;
  const deltaUp = (level2[2] - level2[1]) / (sUpUp - S);
  const deltaDown = (level2[1] - level2[0]) / (S - sDownDown);
  const gamma = (deltaUp - deltaDown) / ((sUpUp - sDownDown) / 2);

  // level2[1] is the middle node at t = 2*dt, which sits at the same spot as S.
  const theta = (level2[1] - tree.price) / (2 * dt);

  // Vega and rho are per unit of vol / rate, matching blackScholesGreeks.
  const dSigma = Math.min(0.01, inputs.sigma / 2);
  const vega =
    (binomialPrice({ ...inputs, sigma: inputs.sigma + dSigma }, type, options) -
      binomialPrice({ ...inputs, sigma: inputs.sigma - dSigma }, type, options)) /
    (2 * dSigma);

  const dR = 0.0001;
  const rho =
    (binomialPrice({ ...inputs, r: inputs.r + dR }, type, options) -
      binomialPrice({ ...inputs, r: inputs.r - dR }, type, options)) /
    (2 * dR);

  return { delta, gamma, theta, vega, rho };
}

/**
 * Early-exercise premium: the American value minus the European value of the
 * same contract, both priced on an identical tree so that discretisation error
 * cancels. Zero for a call when the dividend yield does not exceed the
 * risk-free rate, and positive for American puts.
 */
export function earlyExercisePremium(
  inputs: BSInputs,
  type: OptionType,
  options: BinomialOptions = {},
): number {
  const american = binomialPrice(inputs, type, { ...options, exercise: 'american' });
  const european = binomialPrice(inputs, type, { ...options, exercise: 'european' });
  return american - european;
}
