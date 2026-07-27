/**
 * Foreign exchange: covered interest parity forwards, cross rates, carry, and
 * Garman-Kohlhagen currency option pricing.
 *
 * Quote convention throughout: a rate is the amount of DOMESTIC currency per
 * one unit of FOREIGN currency (EUR/USD quoted as 1.10 means spot = 1.10,
 * domestic = USD, foreign = EUR). Interest rates are continuously compounded
 * decimals and times are in years.
 */

import type { Greeks, OptionType } from '../options/black-scholes';
import { blackScholesGreeks, blackScholesPrice } from '../options/black-scholes';

export interface FxForwardInputs {
  /** Spot rate, domestic per foreign. */
  spot: number;
  /** Domestic (quote currency) risk-free rate. */
  domesticRate: number;
  /** Foreign (base currency) risk-free rate. */
  foreignRate: number;
  /** Time to delivery in years. */
  T: number;
}

/** Covered-interest-parity forward rate: F = S * exp((rd - rf) * T). */
export function fxForward({ spot, domesticRate, foreignRate, T }: FxForwardInputs): number {
  if (!Number.isFinite(spot) || spot <= 0) throw new Error('fxForward: spot must be positive');
  if (!Number.isFinite(T) || T < 0) throw new Error('fxForward: T must be non-negative');
  return spot * Math.exp((domesticRate - foreignRate) * T);
}

/** Forward points = forward - spot (positive when the foreign rate is lower). */
export function forwardPoints(inputs: FxForwardInputs): number {
  return fxForward(inputs) - inputs.spot;
}

/**
 * Deviation of a quoted forward from covered interest parity. A non-zero value
 * is the arbitrage profit per unit of foreign currency, before costs.
 */
export function coveredInterestParityDeviation(
  quotedForward: number,
  inputs: FxForwardInputs,
): number {
  return quotedForward - fxForward(inputs);
}

/**
 * Foreign rate implied by a quoted forward — the CIP relation solved for rf.
 * The gap versus the observed money-market rate is the cross-currency basis.
 */
export function impliedForeignRate(
  quotedForward: number,
  spot: number,
  domesticRate: number,
  T: number,
): number {
  if (T <= 0) throw new Error('impliedForeignRate: T must be positive');
  if (quotedForward <= 0 || spot <= 0) {
    throw new Error('impliedForeignRate: rates must be positive');
  }
  return domesticRate - Math.log(quotedForward / spot) / T;
}

/**
 * Cross rate A/B from two quotes against a common currency C.
 * Both inputs are quoted as C per unit of A and C per unit of B.
 */
export function crossRate(aPerC: number, bPerC: number): number {
  if (!Number.isFinite(bPerC) || bPerC === 0) throw new Error('crossRate: bPerC must be non-zero');
  return aPerC / bPerC;
}

/**
 * Total return of an unhedged carry trade: borrow domestic, invest foreign,
 * unwind at `spotEnd`. Returns a decimal return on the domestic notional.
 */
export function carryTradeReturn(
  spotStart: number,
  spotEnd: number,
  domesticRate: number,
  foreignRate: number,
  T: number,
): number {
  if (spotStart <= 0 || spotEnd <= 0) throw new Error('carryTradeReturn: spots must be positive');
  return (spotEnd / spotStart) * Math.exp(foreignRate * T) - Math.exp(domesticRate * T);
}

export interface FxOptionInputs extends FxForwardInputs {
  /** Strike, domestic per foreign. */
  strike: number;
  /** Volatility of the exchange rate. */
  sigma: number;
}

const toBs = ({ spot, strike, T, domesticRate, foreignRate, sigma }: FxOptionInputs) => ({
  S: spot,
  K: strike,
  T,
  r: domesticRate,
  q: foreignRate,
  sigma,
});

/**
 * Garman-Kohlhagen currency option price — Black-Scholes with the foreign
 * rate acting as the dividend yield. A call is the right to buy one unit of
 * foreign currency for `strike` domestic units.
 */
export function fxOptionPrice(inputs: FxOptionInputs, type: OptionType): number {
  return blackScholesPrice(toBs(inputs), type);
}

/** Greeks for a Garman-Kohlhagen currency option. */
export function fxOptionGreeks(inputs: FxOptionInputs, type: OptionType): Greeks {
  return blackScholesGreeks(toBs(inputs), type);
}

/**
 * Delta-hedged FX forward exposure: the domestic-currency value today of a
 * forward contract struck at `contractRate` for `notional` foreign units.
 */
export function fxForwardValue(
  notional: number,
  contractRate: number,
  inputs: FxForwardInputs,
): number {
  const forward = fxForward(inputs);
  return notional * (forward - contractRate) * Math.exp(-inputs.domesticRate * inputs.T);
}
