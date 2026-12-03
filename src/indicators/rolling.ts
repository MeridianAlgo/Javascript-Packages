/**
 * Internal O(n) rolling-window primitives shared by the indicator modules.
 *
 * Every helper here replaces a naive O(n * period) window scan. They are not
 * part of the public API surface; import them from sibling indicator modules.
 */

/**
 * Rolling sum over a window of `n` values.
 *
 * Any window containing a non-finite value yields `NaN`, matching the
 * behaviour of a recomputed window scan (values before the first full window
 * are `NaN`).
 */
export function rollingSum(xs: readonly number[], n: number): number[] {
  const out: number[] = new Array(xs.length).fill(NaN);
  if (n <= 0) return out;
  let sum = 0;
  let nonFinite = 0;
  for (let i = 0; i < xs.length; i++) {
    if (Number.isFinite(xs[i])) sum += xs[i];
    else nonFinite++;
    if (i >= n) {
      if (Number.isFinite(xs[i - n])) sum -= xs[i - n];
      else nonFinite--;
    }
    if (i >= n - 1) out[i] = nonFinite === 0 ? sum : NaN;
  }
  return out;
}

/**
 * Index of the window extremum ending at each position, via a monotonic deque.
 *
 * Ties resolve to the earliest index in the window, which is what the
 * equivalent left-to-right scan produces.
 */
export function rollingArgExtreme(
  xs: readonly number[],
  n: number,
  mode: 'max' | 'min',
): number[] {
  const out: number[] = new Array(xs.length).fill(-1);
  if (n <= 0) return out;
  const isMax = mode === 'max';
  const dq: number[] = []; // indices, monotonic by value
  let head = 0;
  for (let i = 0; i < xs.length; i++) {
    while (
      dq.length > head &&
      (isMax ? xs[dq[dq.length - 1]] < xs[i] : xs[dq[dq.length - 1]] > xs[i])
    ) {
      dq.pop();
    }
    dq.push(i);
    if (dq[head] <= i - n) head++;
    if (i >= n - 1) out[i] = dq[head];
  }
  return out;
}

/** Rolling maximum over a window of `n` values. */
export function rollingMax(xs: readonly number[], n: number): number[] {
  const idx = rollingArgExtreme(xs, n, 'max');
  return idx.map((j) => (j < 0 ? NaN : xs[j]));
}

/** Rolling minimum over a window of `n` values. */
export function rollingMin(xs: readonly number[], n: number): number[] {
  const idx = rollingArgExtreme(xs, n, 'min');
  return idx.map((j) => (j < 0 ? NaN : xs[j]));
}

/**
 * Linearly weighted moving average (most recent value weighted `n`).
 *
 * Uses the incremental identity `N(i) = N(i-1) + n * x(i) - S(i-1)`, where
 * `S(i-1)` is the plain sum of the previous window.
 */
export function rollingWma(xs: readonly number[], n: number): number[] {
  const out: number[] = new Array(xs.length).fill(NaN);
  if (n <= 0 || xs.length < n) return out;
  const denom = (n * (n + 1)) / 2;
  let weighted = 0;
  let plain = 0;
  for (let i = 0; i < n; i++) {
    weighted += xs[i] * (i + 1);
    plain += xs[i];
  }
  out[n - 1] = weighted / denom;
  for (let i = n; i < xs.length; i++) {
    weighted += n * xs[i] - plain;
    plain += xs[i] - xs[i - n];
    out[i] = weighted / denom;
  }
  return out;
}

/**
 * Rolling mean and sample (n-1) variance in a single O(n) pass.
 *
 * Running sums lose precision when large values leave the window and small
 * ones remain (for example a run of zero returns after a volatile stretch).
 * Whenever the running variance drops to within rounding distance of the
 * largest square seen, the window is recomputed exactly with two passes and
 * the sums are resynchronised, so flat windows report exactly zero.
 */
export function rollingMeanVar(
  xs: readonly number[],
  n: number,
): { mean: number[]; variance: number[] } {
  const mean: number[] = new Array(xs.length).fill(NaN);
  const variance: number[] = new Array(xs.length).fill(NaN);
  if (n <= 1) return { mean, variance };
  let sum = 0;
  let sumSq = 0;
  let maxSq = 0;
  let nonFinite = 0;
  for (let i = 0; i < xs.length; i++) {
    if (Number.isFinite(xs[i])) {
      sum += xs[i];
      sumSq += xs[i] * xs[i];
      if (xs[i] * xs[i] > maxSq) maxSq = xs[i] * xs[i];
    } else nonFinite++;
    if (i >= n) {
      const old = xs[i - n];
      if (Number.isFinite(old)) {
        sum -= old;
        sumSq -= old * old;
      } else nonFinite--;
    }
    if (i >= n - 1 && nonFinite === 0) {
      let m = sum / n;
      let v = (sumSq - sum * m) / (n - 1);
      if (v <= 1e-9 * maxSq) {
        let s = 0;
        let sq = 0;
        for (let j = i - n + 1; j <= i; j++) {
          s += xs[j];
          sq += xs[j] * xs[j];
        }
        m = s / n;
        let ss = 0;
        for (let j = i - n + 1; j <= i; j++) ss += (xs[j] - m) * (xs[j] - m);
        v = ss / (n - 1);
        sum = s;
        sumSq = sq;
      }
      mean[i] = m;
      variance[i] = v;
    }
  }
  return { mean, variance };
}
