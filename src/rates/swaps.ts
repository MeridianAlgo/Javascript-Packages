/**
 * Vanilla interest-rate swaps and FRAs valued off a `DiscountCurve`.
 *
 * Single-curve convention: the same curve discounts cashflows and projects
 * forward rates. Accrual factors are assumed uniform (1 / frequency), which
 * matches the standard textbook par-swap identity
 * `parRate = (1 - DF(T)) / annuity`.
 */

import { DiscountCurve } from './curve';

export type SwapSide = 'payer' | 'receiver';

export interface SwapTerms {
  /** Notional amount. */
  notional: number;
  /** Fixed leg rate as a decimal (0.04 = 4%). */
  fixedRate: number;
  /** Maturity in years. */
  maturity: number;
  /** Fixed-leg payments per year (default 2). */
  frequency?: number;
}

/** Payment times in years, from the first coupon to maturity. */
export function paymentSchedule(maturity: number, frequency = 2): number[] {
  if (!Number.isFinite(maturity) || maturity <= 0) {
    throw new Error('paymentSchedule: maturity must be positive');
  }
  if (!Number.isFinite(frequency) || frequency <= 0) {
    throw new Error('paymentSchedule: frequency must be positive');
  }
  const n = Math.round(maturity * frequency);
  if (n < 1) throw new Error('paymentSchedule: maturity is shorter than one period');
  const tau = 1 / frequency;
  return Array.from({ length: n }, (_, i) => (i + 1) * tau);
}

/** Annuity (PV of 1 unit of fixed rate) — the fixed-leg basis-point value. */
export function swapAnnuity(curve: DiscountCurve, maturity: number, frequency = 2): number {
  const tau = 1 / frequency;
  return paymentSchedule(maturity, frequency).reduce(
    (sum, t) => sum + tau * curve.discountFactor(t),
    0,
  );
}

/** Par (fair) fixed rate that gives the swap zero value today. */
export function parSwapRate(curve: DiscountCurve, maturity: number, frequency = 2): number {
  const annuity = swapAnnuity(curve, maturity, frequency);
  if (annuity <= 0) throw new Error('parSwapRate: non-positive annuity');
  return (1 - curve.discountFactor(maturity)) / annuity;
}

/**
 * Swap value to the given side. A payer swap pays fixed and receives floating,
 * so it gains when the par rate rises above the contract rate.
 */
export function swapNpv(curve: DiscountCurve, terms: SwapTerms, side: SwapSide = 'payer'): number {
  const { notional, fixedRate, maturity, frequency = 2 } = terms;
  const annuity = swapAnnuity(curve, maturity, frequency);
  const par = parSwapRate(curve, maturity, frequency);
  const payerValue = notional * (par - fixedRate) * annuity;
  return side === 'payer' ? payerValue : -payerValue;
}

/**
 * DV01 — value change for a 1bp parallel shift down in zero rates, expressed
 * as a positive number for a payer swap that loses when rates fall.
 */
export function swapDv01(curve: DiscountCurve, terms: SwapTerms, side: SwapSide = 'payer'): number {
  const bp = 0.0001;
  const up = swapNpv(curve.shift(bp), terms, side);
  const down = swapNpv(curve.shift(-bp), terms, side);
  return (up - down) / 2;
}

/**
 * Bootstrap a discount curve from par swap rates.
 *
 * Par rates are linearly interpolated onto the payment grid, then discount
 * factors are solved forward one period at a time.
 */
export function bootstrapSwapCurve(
  parRates: readonly { maturity: number; rate: number }[],
  frequency = 2,
): DiscountCurve {
  if (parRates.length === 0) throw new Error('bootstrapSwapCurve: no par rates given');
  const sorted = [...parRates].sort((a, b) => a.maturity - b.maturity);
  const tau = 1 / frequency;
  const grid = paymentSchedule(sorted[sorted.length - 1].maturity, frequency);

  const rateAt = (t: number): number => {
    if (t <= sorted[0].maturity) return sorted[0].rate;
    const last = sorted[sorted.length - 1];
    if (t >= last.maturity) return last.rate;
    let hi = 1;
    while (sorted[hi].maturity < t) hi++;
    const a = sorted[hi - 1];
    const b = sorted[hi];
    const w = (t - a.maturity) / (b.maturity - a.maturity);
    return a.rate * (1 - w) + b.rate * w;
  };

  const points: { t: number; df: number }[] = [];
  let annuity = 0;
  for (const t of grid) {
    const c = rateAt(t);
    const df = (1 - c * annuity) / (1 + c * tau);
    if (!(df > 0)) throw new Error(`bootstrapSwapCurve: non-positive discount factor at t=${t}`);
    points.push({ t, df });
    annuity += tau * df;
  }
  return new DiscountCurve(points);
}

export interface FraTerms {
  notional: number;
  /** Start of the accrual period, in years. */
  start: number;
  /** End of the accrual period, in years. */
  end: number;
  /** Contract (agreed) simple rate as a decimal. */
  contractRate: number;
}

/** Fair simple forward rate for the FRA period implied by the curve. */
export function fraRate(curve: DiscountCurve, start: number, end: number): number {
  return curve.simpleForwardRate(start, end);
}

/**
 * Value of a long FRA (pays fixed, receives floating), settled at period end.
 */
export function fraValue(curve: DiscountCurve, terms: FraTerms): number {
  const { notional, start, end, contractRate } = terms;
  const tau = end - start;
  const forward = curve.simpleForwardRate(start, end);
  return notional * (forward - contractRate) * tau * curve.discountFactor(end);
}

/**
 * Overnight-index-style compounded rate: turns a series of daily simple rates
 * into the equivalent single simple rate over the period.
 */
export function compoundedOvernightRate(
  dailyRates: readonly number[],
  dayCount = 360,
): number {
  if (dailyRates.length === 0) throw new Error('compoundedOvernightRate: no rates given');
  let growth = 1;
  for (const r of dailyRates) growth *= 1 + r / dayCount;
  return ((growth - 1) * dayCount) / dailyRates.length;
}
