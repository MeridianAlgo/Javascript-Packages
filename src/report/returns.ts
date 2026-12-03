/**
 * Conversions between equity curves and return series, plus annualisation
 * helpers shared by the report functions.
 */

/** Simple period returns from an equity (or price) curve. Length is `n - 1`. */
export function returnsFromEquity(equity: readonly number[]): number[] {
  const out: number[] = [];
  for (let i = 1; i < equity.length; i++) {
    const prev = equity[i - 1];
    out.push(prev !== 0 ? equity[i] / prev - 1 : 0);
  }
  return out;
}

/**
 * Compound simple returns into an equity curve that starts at `start`.
 * Length is `returns.length + 1`.
 */
export function equityFromReturns(returns: readonly number[], start = 1): number[] {
  const out = [start];
  let value = start;
  for (const r of returns) {
    value *= 1 + r;
    out.push(value);
  }
  return out;
}

/** Total compounded return of a simple-return series. */
export function totalReturn(returns: readonly number[]): number {
  let growth = 1;
  for (const r of returns) growth *= 1 + r;
  return growth - 1;
}

/**
 * Geometric annualised return (CAGR) of a simple-return series sampled
 * `periodsPerYear` times a year. Returns -1 when the series loses everything.
 */
export function annualizedReturn(returns: readonly number[], periodsPerYear = 252): number {
  if (returns.length === 0) return 0;
  const growth = 1 + totalReturn(returns);
  if (growth <= 0) return -1;
  return Math.pow(growth, periodsPerYear / returns.length) - 1;
}

/** Annualised sample standard deviation of returns. */
export function annualizedVolatility(returns: readonly number[], periodsPerYear = 252): number {
  const n = returns.length;
  if (n < 2) return 0;
  let mean = 0;
  for (const r of returns) mean += r;
  mean /= n;
  let ss = 0;
  for (const r of returns) ss += (r - mean) * (r - mean);
  return Math.sqrt(ss / (n - 1)) * Math.sqrt(periodsPerYear);
}

/**
 * Annualised downside deviation below `target` (a per-period return),
 * averaged over all observations, as used by the Sortino ratio.
 */
export function annualizedDownsideDeviation(
  returns: readonly number[],
  target = 0,
  periodsPerYear = 252
): number {
  if (returns.length === 0) return 0;
  let ss = 0;
  for (const r of returns) {
    const d = Math.min(0, r - target);
    ss += d * d;
  }
  return Math.sqrt(ss / returns.length) * Math.sqrt(periodsPerYear);
}
