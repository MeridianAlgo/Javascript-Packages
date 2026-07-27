/**
 * Closed-form pricing for the common path-dependent and binary payoffs:
 * single-barrier options (Reiner-Rubinstein), cash/asset-or-nothing digitals,
 * geometric-average Asians (Kemna-Vorst) and arithmetic-average Asians
 * (Turnbull-Wakeman moment matching).
 *
 * All functions use continuous monitoring and the same input convention as
 * `BSInputs`: S spot, K strike, T years, r risk-free, sigma vol, q dividend
 * yield. The cost of carry is b = r - q throughout.
 */

import type { BSInputs, OptionType } from './black-scholes';
import { blackScholesPrice, normalCdf } from './black-scholes';

/** `down` = barrier below spot, `up` = barrier above spot. */
export type BarrierDirection = 'down' | 'up';
/** `in` = option activates when the barrier is touched, `out` = it dies. */
export type BarrierKind = 'in' | 'out';

export interface BarrierInputs extends BSInputs {
  /** Barrier level. */
  H: number;
  /** Cash rebate paid if the option is knocked out (or never knocked in). Default 0. */
  rebate?: number;
}

// ─── Digitals ───────────────────────────────────────────────────────────────

/**
 * Cash-or-nothing binary: pays `cash` if the option finishes in the money.
 */
export function cashOrNothing(inputs: BSInputs, type: OptionType, cash = 1): number {
  const { S, K, T, r, sigma, q = 0 } = inputs;
  if (T <= 0) {
    const itm = type === 'call' ? S > K : S < K;
    return itm ? cash : 0;
  }
  const b = r - q;
  const d2 = (Math.log(S / K) + (b - 0.5 * sigma * sigma) * T) / (sigma * Math.sqrt(T));
  const prob = type === 'call' ? normalCdf(d2) : normalCdf(-d2);
  return cash * Math.exp(-r * T) * prob;
}

/**
 * Asset-or-nothing binary: pays one unit of the underlying if in the money.
 */
export function assetOrNothing(inputs: BSInputs, type: OptionType): number {
  const { S, K, T, r, sigma, q = 0 } = inputs;
  if (T <= 0) {
    const itm = type === 'call' ? S > K : S < K;
    return itm ? S : 0;
  }
  const b = r - q;
  const d1 = (Math.log(S / K) + (b + 0.5 * sigma * sigma) * T) / (sigma * Math.sqrt(T));
  const prob = type === 'call' ? normalCdf(d1) : normalCdf(-d1);
  return S * Math.exp(-q * T) * prob;
}

// ─── Single barrier (Reiner-Rubinstein) ─────────────────────────────────────

/**
 * Single-barrier option with continuous monitoring.
 *
 * Knock-in plus knock-out with the same parameters and no rebate reproduces
 * the vanilla Black-Scholes price (in-out parity).
 */
export function barrierOption(
  inputs: BarrierInputs,
  type: OptionType,
  direction: BarrierDirection,
  kind: BarrierKind,
): number {
  const { S, K, T, r, sigma, q = 0, H, rebate = 0 } = inputs;
  if (!Number.isFinite(H) || H <= 0) throw new Error('barrierOption: H must be positive');
  if (T <= 0 || sigma <= 0) {
    const vanilla = blackScholesPrice(inputs, type);
    const alive = direction === 'down' ? S > H : S < H;
    if (kind === 'out') return alive ? vanilla : rebate;
    return alive ? rebate : vanilla;
  }

  // Already touched at inception: the payoff is decided immediately.
  const breached = direction === 'down' ? S <= H : S >= H;
  if (breached) {
    return kind === 'in' ? blackScholesPrice(inputs, type) : rebate;
  }

  const b = r - q;
  const sqrtT = Math.sqrt(T);
  const vsT = sigma * sqrtT;
  const mu = (b - 0.5 * sigma * sigma) / (sigma * sigma);
  const lambda = Math.sqrt(mu * mu + (2 * r) / (sigma * sigma));

  const phi = type === 'call' ? 1 : -1;
  const eta = direction === 'down' ? 1 : -1;

  const x1 = Math.log(S / K) / vsT + (1 + mu) * vsT;
  const x2 = Math.log(S / H) / vsT + (1 + mu) * vsT;
  const y1 = Math.log((H * H) / (S * K)) / vsT + (1 + mu) * vsT;
  const y2 = Math.log(H / S) / vsT + (1 + mu) * vsT;
  const z = Math.log(H / S) / vsT + lambda * vsT;

  const hs = H / S;
  const carry = Math.exp((b - r) * T);
  const disc = Math.exp(-r * T);

  const A =
    phi * S * carry * normalCdf(phi * x1) - phi * K * disc * normalCdf(phi * (x1 - vsT));
  const B =
    phi * S * carry * normalCdf(phi * x2) - phi * K * disc * normalCdf(phi * (x2 - vsT));
  const C =
    phi * S * carry * Math.pow(hs, 2 * (mu + 1)) * normalCdf(eta * y1) -
    phi * K * disc * Math.pow(hs, 2 * mu) * normalCdf(eta * (y1 - vsT));
  const D =
    phi * S * carry * Math.pow(hs, 2 * (mu + 1)) * normalCdf(eta * y2) -
    phi * K * disc * Math.pow(hs, 2 * mu) * normalCdf(eta * (y2 - vsT));
  // Rebate paid at expiry if never knocked in.
  const E =
    rebate *
    disc *
    (normalCdf(eta * (x2 - vsT)) - Math.pow(hs, 2 * mu) * normalCdf(eta * (y2 - vsT)));
  // Rebate paid at the moment of knock-out.
  const F =
    rebate *
    (Math.pow(hs, mu + lambda) * normalCdf(eta * z) +
      Math.pow(hs, mu - lambda) * normalCdf(eta * (z - 2 * lambda * vsT)));

  const strikeAboveBarrier = K > H;

  if (kind === 'in') {
    if (type === 'call' && direction === 'down') return strikeAboveBarrier ? C + E : A - B + D + E;
    if (type === 'call' && direction === 'up') return strikeAboveBarrier ? A + E : B - C + D + E;
    if (type === 'put' && direction === 'down') return strikeAboveBarrier ? B - C + D + E : A + E;
    return strikeAboveBarrier ? A - B + D + E : C + E;
  }

  if (type === 'call' && direction === 'down') return strikeAboveBarrier ? A - C + F : B - D + F;
  if (type === 'call' && direction === 'up') return strikeAboveBarrier ? F : A - B + C - D + F;
  if (type === 'put' && direction === 'down') return strikeAboveBarrier ? A - B + C - D + F : F;
  return strikeAboveBarrier ? B - D + F : A - C + F;
}

// ─── Asian options ──────────────────────────────────────────────────────────

/**
 * Geometric-average-price Asian option (Kemna-Vorst closed form).
 *
 * Exact under geometric averaging; also the standard control variate for
 * Monte-Carlo pricing of arithmetic Asians.
 */
export function geometricAsian(inputs: BSInputs, type: OptionType): number {
  const { S, K, T, r, sigma, q = 0 } = inputs;
  if (T <= 0) return type === 'call' ? Math.max(S - K, 0) : Math.max(K - S, 0);
  const b = r - q;
  const sigmaA = sigma / Math.sqrt(3);
  const bA = 0.5 * (b - (sigma * sigma) / 6);
  // Black-Scholes with the adjusted vol and carry (q = r - bA).
  return blackScholesPrice({ S, K, T, r, sigma: sigmaA, q: r - bA }, type);
}

/**
 * Arithmetic-average-price Asian option, Turnbull-Wakeman moment-matched
 * approximation. Accurate for typical vols and tenors; use Monte Carlo when
 * sigma * sqrt(T) is large.
 */
export function arithmeticAsian(inputs: BSInputs, type: OptionType): number {
  const { S, K, T, r, sigma, q = 0 } = inputs;
  if (T <= 0) return type === 'call' ? Math.max(S - K, 0) : Math.max(K - S, 0);
  const b = r - q;
  const s2 = sigma * sigma;

  // First two moments of the arithmetic average over [0, T].
  const m1 =
    Math.abs(b) < 1e-8 ? S : (S * (Math.exp(b * T) - 1)) / (b * T);
  let m2: number;
  if (Math.abs(b) < 1e-8) {
    m2 = (2 * S * S * (Math.exp(s2 * T) - 1 - s2 * T)) / (s2 * s2 * T * T);
  } else {
    const term1 =
      (2 * S * S * Math.exp((2 * b + s2) * T)) / ((b + s2) * (2 * b + s2) * T * T);
    const term2 =
      ((2 * S * S) / (b * T * T)) *
      (1 / (2 * b + s2) - Math.exp(b * T) / (b + s2));
    m2 = term1 + term2;
  }

  const sigmaA = Math.sqrt(Math.log(m2 / (m1 * m1)) / T);
  const bA = Math.log(m1 / S) / T;
  return blackScholesPrice({ S, K, T, r, sigma: sigmaA, q: r - bA }, type);
}
