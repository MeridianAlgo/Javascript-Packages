/**
 * Rolling-window performance metrics.
 *
 * Every function returns an array the same length as its input, with `NaN`
 * before the first full window, and runs in O(n) regardless of window size.
 */

import { rollingMeanVar } from '../indicators/rolling';

function checkWindow(window: number): void {
  if (!Number.isInteger(window) || window < 2) {
    throw new RangeError(`window must be an integer >= 2, got ${window}`);
  }
}

/** Rolling annualised volatility (sample standard deviation). */
export function rollingVolatility(
  returns: readonly number[],
  window: number,
  periodsPerYear = 252
): number[] {
  checkWindow(window);
  const { variance } = rollingMeanVar(returns, window);
  const scale = Math.sqrt(periodsPerYear);
  return variance.map((v) => (Number.isNaN(v) ? NaN : Math.sqrt(v) * scale));
}

/**
 * Rolling annualised Sharpe ratio. `riskFreeRate` is an annual rate,
 * converted to a per-period rate by dividing by `periodsPerYear`. A window
 * with zero volatility yields 0.
 */
export function rollingSharpe(
  returns: readonly number[],
  window: number,
  riskFreeRate = 0,
  periodsPerYear = 252
): number[] {
  checkWindow(window);
  const rf = riskFreeRate / periodsPerYear;
  const { mean, variance } = rollingMeanVar(returns, window);
  const scale = Math.sqrt(periodsPerYear);
  return mean.map((m, i) => {
    if (Number.isNaN(m)) return NaN;
    const sd = Math.sqrt(variance[i]);
    return sd > 0 ? ((m - rf) / sd) * scale : 0;
  });
}

/**
 * Rolling sample covariance, variance of x and variance of y in one pass.
 * Falls back to an exact recomputation (and resynchronises the running sums)
 * when either variance is small enough for rounding residue to matter.
 */
function rollingMoments(
  x: readonly number[],
  y: readonly number[],
  window: number
): { cov: number[]; varX: number[]; varY: number[] } {
  if (x.length !== y.length) throw new RangeError('series must have the same length');
  const n = x.length;
  const cov = new Array<number>(n).fill(NaN);
  const varX = new Array<number>(n).fill(NaN);
  const varY = new Array<number>(n).fill(NaN);
  let sx = 0;
  let sy = 0;
  let sxx = 0;
  let syy = 0;
  let sxy = 0;
  let maxX = 0;
  let maxY = 0;
  let bad = 0;
  const d = window - 1;

  for (let i = 0; i < n; i++) {
    const xi = x[i];
    const yi = y[i];
    if (Number.isFinite(xi) && Number.isFinite(yi)) {
      sx += xi;
      sy += yi;
      sxx += xi * xi;
      syy += yi * yi;
      sxy += xi * yi;
      if (xi * xi > maxX) maxX = xi * xi;
      if (yi * yi > maxY) maxY = yi * yi;
    } else bad++;

    if (i >= window) {
      const xo = x[i - window];
      const yo = y[i - window];
      if (Number.isFinite(xo) && Number.isFinite(yo)) {
        sx -= xo;
        sy -= yo;
        sxx -= xo * xo;
        syy -= yo * yo;
        sxy -= xo * yo;
      } else bad--;
    }

    if (i >= window - 1 && bad === 0) {
      let vx = (sxx - (sx * sx) / window) / d;
      let vy = (syy - (sy * sy) / window) / d;
      let c = (sxy - (sx * sy) / window) / d;
      if (vx <= 1e-9 * maxX || vy <= 1e-9 * maxY) {
        sx = sy = sxx = syy = sxy = 0;
        for (let j = i - window + 1; j <= i; j++) {
          sx += x[j];
          sy += y[j];
          sxx += x[j] * x[j];
          syy += y[j] * y[j];
          sxy += x[j] * y[j];
        }
        const mx = sx / window;
        const my = sy / window;
        let ssx = 0;
        let ssy = 0;
        let sp = 0;
        for (let j = i - window + 1; j <= i; j++) {
          ssx += (x[j] - mx) * (x[j] - mx);
          ssy += (y[j] - my) * (y[j] - my);
          sp += (x[j] - mx) * (y[j] - my);
        }
        vx = ssx / d;
        vy = ssy / d;
        c = sp / d;
      }
      varX[i] = vx;
      varY[i] = vy;
      cov[i] = c;
    }
  }
  return { cov, varX, varY };
}

/** Rolling Pearson correlation between two return series. */
export function rollingCorrelation(
  x: readonly number[],
  y: readonly number[],
  window: number
): number[] {
  checkWindow(window);
  const { cov, varX, varY } = rollingMoments(x, y, window);
  return cov.map((c, i) => {
    if (Number.isNaN(c)) return NaN;
    const denom = Math.sqrt(varX[i] * varY[i]);
    return denom > 0 ? Math.max(-1, Math.min(1, c / denom)) : 0;
  });
}

/** Rolling beta of `returns` against `benchmark` (cov / var of benchmark). */
export function rollingBeta(
  returns: readonly number[],
  benchmark: readonly number[],
  window: number
): number[] {
  checkWindow(window);
  const { cov, varY } = rollingMoments(returns, benchmark, window);
  return cov.map((c, i) => {
    if (Number.isNaN(c)) return NaN;
    return varY[i] > 0 ? c / varY[i] : 0;
  });
}

/**
 * Rolling maximum drawdown of an equity curve over the trailing `window`
 * observations (a value in [-1, 0]). O(n * window) worst case; intended for
 * charting rather than hot loops.
 */
export function rollingMaxDrawdown(equity: readonly number[], window: number): number[] {
  checkWindow(window);
  const out = new Array<number>(equity.length).fill(NaN);
  for (let i = window - 1; i < equity.length; i++) {
    let peak = equity[i - window + 1];
    let worst = 0;
    for (let j = i - window + 1; j <= i; j++) {
      if (equity[j] > peak) peak = equity[j];
      if (peak > 0) {
        const dd = equity[j] / peak - 1;
        if (dd < worst) worst = dd;
      }
    }
    out[i] = worst;
  }
  return out;
}
