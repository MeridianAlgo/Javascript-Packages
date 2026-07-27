/**
 * Discount curve: the term structure of discount factors used to value linear
 * interest-rate products (swaps, FRAs, forward-starting cashflows).
 *
 * Rates are continuously compounded unless a function says otherwise, and
 * times are in years. Interpolation is log-linear in the discount factor,
 * which is equivalent to piecewise-constant instantaneous forward rates — the
 * market standard for a curve built from deposits and swaps.
 */

export interface CurvePoint {
  /** Time in years from the curve's valuation date. */
  t: number;
  /** Discount factor for that time. */
  df: number;
}

export class DiscountCurve {
  private readonly points: CurvePoint[];

  constructor(points: readonly CurvePoint[]) {
    if (points.length === 0) throw new Error('DiscountCurve: at least one point is required');
    const sorted = [...points].sort((a, b) => a.t - b.t);
    for (const p of sorted) {
      if (!Number.isFinite(p.t) || p.t <= 0) {
        throw new Error('DiscountCurve: point times must be positive');
      }
      if (!Number.isFinite(p.df) || p.df <= 0) {
        throw new Error('DiscountCurve: discount factors must be positive');
      }
    }
    this.points = sorted;
  }

  /** Build a curve from continuously compounded zero rates. */
  static fromZeroRates(rates: readonly { t: number; rate: number }[]): DiscountCurve {
    return new DiscountCurve(rates.map(({ t, rate }) => ({ t, df: Math.exp(-rate * t) })));
  }

  /** Curve nodes, sorted by time. */
  get nodes(): readonly CurvePoint[] {
    return this.points;
  }

  /** Longest node time on the curve. */
  get maxTime(): number {
    return this.points[this.points.length - 1].t;
  }

  /**
   * Discount factor for time `t`. Beyond the last node the zero rate is held
   * flat; before the first node the first node's zero rate is used.
   */
  discountFactor(t: number): number {
    if (!Number.isFinite(t) || t < 0) throw new Error('DiscountCurve: t must be non-negative');
    if (t === 0) return 1;
    const pts = this.points;
    const first = pts[0];
    if (t <= first.t) {
      const zero = -Math.log(first.df) / first.t;
      return Math.exp(-zero * t);
    }
    const last = pts[pts.length - 1];
    if (t >= last.t) {
      const zero = -Math.log(last.df) / last.t;
      return Math.exp(-zero * t);
    }
    let hi = 1;
    while (pts[hi].t < t) hi++;
    const a = pts[hi - 1];
    const b = pts[hi];
    const w = (t - a.t) / (b.t - a.t);
    return Math.exp(Math.log(a.df) * (1 - w) + Math.log(b.df) * w);
  }

  /** Continuously compounded zero rate for time `t`. */
  zeroRate(t: number): number {
    if (t <= 0) throw new Error('DiscountCurve: zeroRate requires t > 0');
    return -Math.log(this.discountFactor(t)) / t;
  }

  /** Continuously compounded forward rate between `t1` and `t2`. */
  forwardRate(t1: number, t2: number): number {
    if (t2 <= t1) throw new Error('DiscountCurve: forwardRate requires t2 > t1');
    return Math.log(this.discountFactor(t1) / this.discountFactor(t2)) / (t2 - t1);
  }

  /** Simple (money-market) forward rate between `t1` and `t2`. */
  simpleForwardRate(t1: number, t2: number): number {
    if (t2 <= t1) throw new Error('DiscountCurve: simpleForwardRate requires t2 > t1');
    return (this.discountFactor(t1) / this.discountFactor(t2) - 1) / (t2 - t1);
  }

  /** Present value of dated cashflows. */
  presentValue(cashflows: readonly { t: number; amount: number }[]): number {
    return cashflows.reduce((sum, cf) => sum + cf.amount * this.discountFactor(cf.t), 0);
  }

  /** Copy of the curve with every zero rate shifted by `bump` (in decimal). */
  shift(bump: number): DiscountCurve {
    return new DiscountCurve(
      this.points.map(({ t, df }) => ({ t, df: df * Math.exp(-bump * t) })),
    );
  }
}
