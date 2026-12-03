/**
 * One-call performance summary for an equity curve or return series, with a
 * plain-text formatter for terminals and logs.
 */

import { MathUtils } from '../utils/math';
import { downCaptureRatio, upCaptureRatio, battingAverage } from '../risk/benchmark-analytics';
import {
  annualizedDownsideDeviation,
  annualizedReturn,
  annualizedVolatility,
  equityFromReturns,
  returnsFromEquity,
  totalReturn,
} from './returns';

export interface ReportInput {
  /** Equity curve (portfolio value over time). Give this or `returns`. */
  equity?: readonly number[];
  /** Simple period returns. Give this or `equity`. */
  returns?: readonly number[];
  /**
   * Timestamps. With `equity`, one per equity point; with `returns`, one per
   * return (the end of each period). Enables the monthly table, dated
   * drawdowns and `periodsPerYear` inference.
   */
  dates?: readonly Date[];
  /** Benchmark simple returns, aligned with the strategy's returns. */
  benchmarkReturns?: readonly number[];
  /** Annual risk-free rate, e.g. 0.04. Default 0. */
  riskFreeRate?: number;
  /**
   * Observations per year. Inferred from `dates` when omitted (252 for
   * weekday-daily, 365 for daily data with weekend bars, 52 weekly, 12
   * monthly, 4 quarterly, 1 yearly); otherwise 252.
   */
  periodsPerYear?: number;
  /** How many of the deepest drawdowns to list. Default 5. */
  topDrawdowns?: number;
}

export interface DrawdownPeriod {
  /** Depth as a negative fraction, e.g. -0.18. */
  depth: number;
  /** Index into the equity curve of the prior peak. */
  peakIndex: number;
  troughIndex: number;
  /** Index where equity regained the peak, or -1 if it has not. */
  recoveryIndex: number;
  /** Periods from peak to recovery (or to the end of the data). */
  length: number;
  peakDate?: Date;
  troughDate?: Date;
  recoveryDate?: Date;
}

export interface MonthlyReturnsRow {
  year: number;
  /** Twelve entries, January first; `null` for months with no data. */
  months: (number | null)[];
  /** Compounded return over the months present. */
  total: number;
}

export interface BenchmarkComparison {
  beta: number;
  /** Annualised Jensen's alpha. */
  alpha: number;
  correlation: number;
  trackingError: number;
  informationRatio: number;
  upCapture: number;
  downCapture: number;
  battingAverage: number;
  benchmarkTotalReturn: number;
  benchmarkCagr: number;
}

export interface PerformanceReport {
  start?: Date;
  end?: Date;
  periods: number;
  periodsPerYear: number;
  totalReturn: number;
  cagr: number;
  volatility: number;
  sharpe: number;
  sortino: number;
  calmar: number;
  maxDrawdown: number;
  /** Longest stretch below a prior peak, in periods. */
  longestDrawdown: number;
  currentDrawdown: number;
  bestPeriod: number;
  worstPeriod: number;
  winRate: number;
  profitFactor: number;
  averageWin: number;
  averageLoss: number;
  skewness: number;
  excessKurtosis: number;
  /** Historical 95% value at risk: the 5th-percentile period return. */
  var95: number;
  /** Mean of period returns at or below `var95`. */
  cvar95: number;
  drawdowns: DrawdownPeriod[];
  monthly?: MonthlyReturnsRow[];
  benchmark?: BenchmarkComparison;
}

const DAY_MS = 86_400_000;

/** Guess observations per year from timestamp spacing. */
export function inferPeriodsPerYear(dates: readonly Date[]): number {
  if (dates.length < 3) return 252;
  const gaps: number[] = [];
  let weekend = false;
  for (let i = 1; i < dates.length; i++) {
    gaps.push((dates[i].getTime() - dates[i - 1].getTime()) / DAY_MS);
    const dow = dates[i].getUTCDay();
    if (dow === 0 || dow === 6) weekend = true;
  }
  const median = MathUtils.median(gaps);
  if (median <= 0) return 252;
  if (median < 2) return weekend ? 365 : 252;
  if (median < 10) return 52;
  if (median < 45) return 12;
  if (median < 150) return 4;
  return 1;
}

/**
 * Calendar-month returns, compounded from period returns. `dates[i]` is the
 * end of the period that earned `returns[i]`; months use UTC.
 */
export function monthlyReturns(
  returns: readonly number[],
  dates: readonly Date[]
): MonthlyReturnsRow[] {
  if (returns.length !== dates.length) {
    throw new RangeError('returns and dates must have the same length');
  }
  const byYear = new Map<number, { growth: number[]; seen: boolean[] }>();
  for (let i = 0; i < returns.length; i++) {
    const y = dates[i].getUTCFullYear();
    const m = dates[i].getUTCMonth();
    let row = byYear.get(y);
    if (!row) {
      row = { growth: new Array(12).fill(1), seen: new Array(12).fill(false) };
      byYear.set(y, row);
    }
    row.growth[m] *= 1 + returns[i];
    row.seen[m] = true;
  }
  return [...byYear.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([year, { growth, seen }]) => {
      let total = 1;
      const months = growth.map((g, m) => {
        if (!seen[m]) return null;
        total *= g;
        return g - 1;
      });
      return { year, months, total: total - 1 };
    });
}

function drawdownPeriods(equity: readonly number[]): DrawdownPeriod[] {
  const out: DrawdownPeriod[] = [];
  if (equity.length === 0) return out;
  let peak = equity[0];
  let peakIdx = 0;
  let trough = peak;
  let troughIdx = 0;
  let inDD = false;
  for (let i = 1; i < equity.length; i++) {
    if (equity[i] >= peak) {
      if (inDD) {
        out.push({
          depth: peak > 0 ? trough / peak - 1 : 0,
          peakIndex: peakIdx,
          troughIndex: troughIdx,
          recoveryIndex: i,
          length: i - peakIdx,
        });
        inDD = false;
      }
      peak = equity[i];
      peakIdx = i;
    } else {
      if (!inDD || equity[i] < trough) {
        trough = equity[i];
        troughIdx = i;
      }
      inDD = true;
    }
  }
  if (inDD) {
    out.push({
      depth: peak > 0 ? trough / peak - 1 : 0,
      peakIndex: peakIdx,
      troughIndex: troughIdx,
      recoveryIndex: -1,
      length: equity.length - 1 - peakIdx,
    });
  }
  return out;
}

/**
 * Summarise the performance of an equity curve or return series.
 *
 * @example
 * const report = performanceReport({ equity: result.equity.map(e => e.equity),
 *                                    dates: result.equity.map(e => e.t) });
 * console.log(formatPerformanceReport(report));
 */
export function performanceReport(input: ReportInput): PerformanceReport {
  let equity: number[];
  let returns: number[];
  let returnDates: readonly Date[] | undefined;
  let equityDates: (Date | undefined)[] | undefined;

  if (input.equity) {
    equity = [...input.equity];
    returns = returnsFromEquity(equity);
    if (input.dates) {
      if (input.dates.length !== equity.length) {
        throw new RangeError('dates must have one entry per equity point');
      }
      returnDates = input.dates.slice(1);
      equityDates = [...input.dates];
    }
  } else if (input.returns) {
    returns = [...input.returns];
    equity = equityFromReturns(returns);
    if (input.dates) {
      if (input.dates.length !== returns.length) {
        throw new RangeError('dates must have one entry per return');
      }
      returnDates = input.dates;
      equityDates = [input.dates[0], ...input.dates];
    }
  } else {
    throw new Error('performanceReport needs `equity` or `returns`');
  }

  if (returns.length === 0) throw new Error('performanceReport needs at least two equity points');

  const ppy = input.periodsPerYear ?? (input.dates ? inferPeriodsPerYear(input.dates) : 252);
  const rfAnnual = input.riskFreeRate ?? 0;
  const rf = rfAnnual / ppy;

  const mean = MathUtils.mean(returns);
  const sd = MathUtils.std(returns);
  const vol = annualizedVolatility(returns, ppy);
  const cagr = annualizedReturn(returns, ppy);
  const downside = annualizedDownsideDeviation(returns, rf, ppy);

  const periods = drawdownPeriods(equity);
  let maxDD = 0;
  let longest = 0;
  for (const p of periods) {
    if (p.depth < maxDD) maxDD = p.depth;
    if (p.length > longest) longest = p.length;
  }
  let peak = equity[0];
  for (const v of equity) if (v > peak) peak = v;
  const last = equity[equity.length - 1];
  const currentDD = peak > 0 ? Math.min(0, last / peak - 1) : 0;

  let best = -Infinity;
  let worst = Infinity;
  for (const r of returns) {
    if (r > best) best = r;
    if (r < worst) worst = r;
  }

  const wins = returns.filter((r) => r > 0);
  const losses = returns.filter((r) => r < 0);
  const grossWin = wins.reduce((a, b) => a + b, 0);
  const grossLoss = -losses.reduce((a, b) => a + b, 0);

  const var95 = MathUtils.percentile(returns, 0.05);
  const tail = returns.filter((r) => r <= var95);
  const cvar95 = tail.length > 0 ? MathUtils.mean(tail) : var95;

  const topN = input.topDrawdowns ?? 5;
  const drawdowns = [...periods]
    .sort((a, b) => a.depth - b.depth)
    .slice(0, topN)
    .map((p) => {
      if (!equityDates) return p;
      return {
        ...p,
        peakDate: equityDates[p.peakIndex],
        troughDate: equityDates[p.troughIndex],
        recoveryDate: p.recoveryIndex >= 0 ? equityDates[p.recoveryIndex] : undefined,
      };
    });

  const report: PerformanceReport = {
    start: equityDates?.[0],
    end: equityDates?.[equityDates.length - 1],
    periods: returns.length,
    periodsPerYear: ppy,
    totalReturn: totalReturn(returns),
    cagr,
    volatility: vol,
    sharpe: sd > 0 ? ((mean - rf) / sd) * Math.sqrt(ppy) : 0,
    sortino: downside > 0 ? ((mean - rf) * ppy) / downside : 0,
    calmar: maxDD < 0 ? cagr / -maxDD : 0,
    maxDrawdown: maxDD,
    longestDrawdown: longest,
    currentDrawdown: currentDD,
    bestPeriod: best,
    worstPeriod: worst,
    winRate: wins.length / returns.length,
    profitFactor: grossLoss > 0 ? grossWin / grossLoss : grossWin > 0 ? Infinity : 0,
    averageWin: wins.length > 0 ? grossWin / wins.length : 0,
    averageLoss: losses.length > 0 ? -grossLoss / losses.length : 0,
    skewness: MathUtils.skewness(returns),
    excessKurtosis: MathUtils.kurtosis(returns),
    var95,
    cvar95,
    drawdowns,
  };

  if (returnDates) report.monthly = monthlyReturns(returns, returnDates);

  if (input.benchmarkReturns) {
    const b = [...input.benchmarkReturns];
    if (b.length !== returns.length) {
      throw new RangeError(`benchmarkReturns has ${b.length} entries; expected ${returns.length}`);
    }
    const varB = MathUtils.variance(b);
    const beta = varB > 0 ? MathUtils.covariance(returns, b) / varB : 0;
    const active = returns.map((r, i) => r - b[i]);
    const activeSd = MathUtils.std(active);
    report.benchmark = {
      beta,
      alpha: (mean - rf - beta * (MathUtils.mean(b) - rf)) * ppy,
      correlation: MathUtils.correlation(returns, b),
      trackingError: activeSd * Math.sqrt(ppy),
      informationRatio: activeSd > 0 ? (MathUtils.mean(active) / activeSd) * Math.sqrt(ppy) : 0,
      upCapture: upCaptureRatio({ portfolio: returns, benchmark: b }),
      downCapture: downCaptureRatio({ portfolio: returns, benchmark: b }),
      battingAverage: battingAverage({ portfolio: returns, benchmark: b }),
      benchmarkTotalReturn: totalReturn(b),
      benchmarkCagr: annualizedReturn(b, ppy),
    };
  }

  return report;
}

function pct(x: number, digits = 2): string {
  if (!Number.isFinite(x)) return x > 0 ? 'inf' : x < 0 ? '-inf' : 'n/a';
  return `${(x * 100).toFixed(digits)}%`;
}

function num(x: number, digits = 2): string {
  if (!Number.isFinite(x)) return x > 0 ? 'inf' : x < 0 ? '-inf' : 'n/a';
  return x.toFixed(digits);
}

function day(d: Date | undefined): string {
  return d ? d.toISOString().slice(0, 10) : '-';
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** Render a report as aligned plain text. */
export function formatPerformanceReport(report: PerformanceReport): string {
  const rows: [string, string][] = [];
  if (report.start || report.end) rows.push(['Period', `${day(report.start)} to ${day(report.end)}`]);
  rows.push(
    ['Observations', `${report.periods} (${report.periodsPerYear}/yr)`],
    ['Total return', pct(report.totalReturn)],
    ['CAGR', pct(report.cagr)],
    ['Volatility', pct(report.volatility)],
    ['Sharpe', num(report.sharpe)],
    ['Sortino', num(report.sortino)],
    ['Calmar', num(report.calmar)],
    ['Max drawdown', pct(report.maxDrawdown)],
    ['Longest drawdown', `${report.longestDrawdown} periods`],
    ['Current drawdown', pct(report.currentDrawdown)],
    ['Best period', pct(report.bestPeriod)],
    ['Worst period', pct(report.worstPeriod)],
    ['Win rate', pct(report.winRate, 1)],
    ['Profit factor', num(report.profitFactor)],
    ['Average win', pct(report.averageWin)],
    ['Average loss', pct(report.averageLoss)],
    ['Skewness', num(report.skewness)],
    ['Excess kurtosis', num(report.excessKurtosis)],
    ['VaR 95%', pct(report.var95)],
    ['CVaR 95%', pct(report.cvar95)]
  );

  if (report.benchmark) {
    const b = report.benchmark;
    rows.push(
      ['Benchmark return', pct(b.benchmarkTotalReturn)],
      ['Benchmark CAGR', pct(b.benchmarkCagr)],
      ['Beta', num(b.beta)],
      ['Alpha (ann.)', pct(b.alpha)],
      ['Correlation', num(b.correlation)],
      ['Tracking error', pct(b.trackingError)],
      ['Information ratio', num(b.informationRatio)],
      ['Up capture', num(b.upCapture)],
      ['Down capture', num(b.downCapture)],
      ['Batting average', pct(b.battingAverage, 1)]
    );
  }

  const width = Math.max(...rows.map(([k]) => k.length));
  const lines = rows.map(([k, v]) => `${k.padEnd(width)}  ${v}`);

  if (report.drawdowns.length > 0) {
    lines.push('', 'Worst drawdowns');
    lines.push('  Depth     Peak        Trough      Recovery    Length');
    for (const d of report.drawdowns) {
      const recovery = d.recoveryIndex < 0 ? 'open' : d.recoveryDate ? day(d.recoveryDate) : String(d.recoveryIndex);
      const peak = d.peakDate ? day(d.peakDate) : String(d.peakIndex);
      const trough = d.troughDate ? day(d.troughDate) : String(d.troughIndex);
      lines.push(
        `  ${pct(d.depth).padStart(8)}  ${peak.padEnd(10)}  ${trough.padEnd(10)}  ${recovery.padEnd(10)}  ${d.length}`
      );
    }
  }

  if (report.monthly && report.monthly.length > 0) {
    lines.push('', 'Monthly returns (%)');
    lines.push(`  Year ${MONTHS.map((m) => m.padStart(6)).join('')}  ${'Year'.padStart(7)}`);
    for (const row of report.monthly) {
      const cells = row.months.map((m) => (m === null ? '' : (m * 100).toFixed(1)).padStart(6)).join('');
      lines.push(`  ${row.year} ${cells}  ${(row.total * 100).toFixed(1).padStart(7)}`);
    }
  }

  return lines.join('\n');
}
