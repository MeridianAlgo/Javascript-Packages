import { describe, it, expect } from '@jest/globals';
import {
  returnsFromEquity,
  equityFromReturns,
  totalReturn,
  annualizedReturn,
  annualizedVolatility,
  annualizedDownsideDeviation,
  rollingVolatility,
  rollingSharpe,
  rollingBeta,
  rollingCorrelation,
  rollingMaxDrawdown,
  performanceReport,
  formatPerformanceReport,
  monthlyReturns,
  inferPeriodsPerYear,
} from '../src/report';
import { MathUtils } from '../src/utils/math';
import { normalRng } from '../src/stochastic/rng';

function weekdays(start: Date, count: number): Date[] {
  const out: Date[] = [];
  const d = new Date(start);
  while (out.length < count) {
    const dow = d.getUTCDay();
    if (dow !== 0 && dow !== 6) out.push(new Date(d));
    d.setUTCDate(d.getUTCDate() + 1);
  }
  return out;
}

describe('return conversions', () => {
  it('converts equity to returns and back', () => {
    const equity = [100, 110, 99, 108.9];
    const r = returnsFromEquity(equity);
    expect(r.map((x) => +x.toFixed(10))).toEqual([0.1, -0.1, 0.1]);
    const rebuilt = equityFromReturns(r, 100);
    rebuilt.forEach((v, i) => expect(v).toBeCloseTo(equity[i], 10));
    expect(returnsFromEquity([0, 5])).toEqual([0]);
    expect(returnsFromEquity([1])).toEqual([]);
  });

  it('compounds and annualises returns', () => {
    expect(totalReturn([0.1, -0.1])).toBeCloseTo(-0.01, 12);
    const daily = new Array(252).fill(Math.pow(1.1, 1 / 252) - 1);
    expect(annualizedReturn(daily)).toBeCloseTo(0.1, 10);
    expect(annualizedReturn([])).toBe(0);
    expect(annualizedReturn([-1])).toBe(-1);
    expect(annualizedReturn([0.01, 0.02], 12)).toBeCloseTo(Math.pow(1.01 * 1.02, 6) - 1, 12);
  });

  it('annualises volatility and downside deviation', () => {
    const r = [0.01, -0.01, 0.02, -0.02];
    expect(annualizedVolatility(r)).toBeCloseTo(MathUtils.std(r) * Math.sqrt(252), 12);
    expect(annualizedVolatility([0.01])).toBe(0);
    expect(annualizedDownsideDeviation(r)).toBeCloseTo(Math.sqrt((0.0001 + 0.0004) / 4) * Math.sqrt(252), 12);
    expect(annualizedDownsideDeviation([])).toBe(0);
  });
});

describe('rolling metrics', () => {
  const z = normalRng(5);
  const bench = Array.from({ length: 300 }, () => 0.01 * z());
  const strat = bench.map((b) => 1.3 * b + 0.002 * z());

  function naive(fn: (xs: number[], ys: number[]) => number, window: number): number[] {
    return strat.map((_, i) =>
      i < window - 1 ? NaN : fn(strat.slice(i - window + 1, i + 1), bench.slice(i - window + 1, i + 1))
    );
  }

  it('matches a recomputed window for volatility and Sharpe', () => {
    const vol = rollingVolatility(strat, 20);
    const sharpe = rollingSharpe(strat, 20, 0.02);
    const wantVol = naive((x) => MathUtils.std(x) * Math.sqrt(252), 20);
    const wantSharpe = naive((x) => ((MathUtils.mean(x) - 0.02 / 252) / MathUtils.std(x)) * Math.sqrt(252), 20);
    expect(vol.slice(0, 19).every(Number.isNaN)).toBe(true);
    for (let i = 19; i < strat.length; i++) {
      expect(vol[i]).toBeCloseTo(wantVol[i], 9);
      expect(sharpe[i]).toBeCloseTo(wantSharpe[i], 7);
    }
  });

  it('matches a recomputed window for beta and correlation', () => {
    const beta = rollingBeta(strat, bench, 60);
    const corr = rollingCorrelation(strat, bench, 60);
    const wantBeta = naive((x, y) => MathUtils.covariance(x, y) / MathUtils.variance(y), 60);
    const wantCorr = naive((x, y) => MathUtils.correlation(x, y), 60);
    for (let i = 59; i < strat.length; i++) {
      expect(beta[i]).toBeCloseTo(wantBeta[i], 8);
      expect(corr[i]).toBeCloseTo(wantCorr[i], 8);
    }
    expect(beta[beta.length - 1]).toBeGreaterThan(1.1);
    expect(beta[beta.length - 1]).toBeLessThan(1.5);
  });

  it('handles flat windows, NaN inputs and bad arguments', () => {
    expect(rollingSharpe([0.01, 0.01, 0.01], 2)).toEqual([NaN, 0, 0]);
    expect(rollingCorrelation([1, 1, 1], [1, 2, 3], 2)).toEqual([NaN, 0, 0]);
    expect(rollingBeta([1, 2, 3], [1, 1, 1], 2)).toEqual([NaN, 0, 0]);
    const withGap = rollingVolatility([0.01, NaN, 0.02, 0.03, 0.01], 2);
    expect(Number.isNaN(withGap[1])).toBe(true);
    expect(Number.isNaN(withGap[2])).toBe(true);
    expect(withGap[3]).toBeGreaterThan(0);
    expect(() => rollingVolatility([1, 2], 1)).toThrow(RangeError);
    expect(() => rollingBeta([1, 2], [1], 2)).toThrow(RangeError);
  });

  it('computes trailing max drawdown', () => {
    expect(rollingMaxDrawdown([100, 120, 90, 95, 130], 3)).toEqual([NaN, NaN, -0.25, -0.25, 0]);
  });
});

describe('performanceReport', () => {
  const equity = [100, 105, 102, 108, 97, 99, 110, 111];

  it('summarises an equity curve', () => {
    const r = performanceReport({ equity, periodsPerYear: 252 });
    expect(r.periods).toBe(7);
    expect(r.totalReturn).toBeCloseTo(0.11, 12);
    expect(r.maxDrawdown).toBeCloseTo(97 / 108 - 1, 12);
    expect(r.longestDrawdown).toBe(3);
    expect(r.currentDrawdown).toBe(0);
    expect(r.winRate).toBeCloseTo(5 / 7, 12);
    expect(r.bestPeriod).toBeCloseTo(110 / 99 - 1, 12);
    expect(r.worstPeriod).toBeCloseTo(97 / 108 - 1, 12);
    expect(r.calmar).toBeCloseTo(r.cagr / -r.maxDrawdown, 12);
    expect(r.cvar95).toBeLessThanOrEqual(r.var95);
    expect(r.drawdowns[0].depth).toBeCloseTo(r.maxDrawdown, 12);
    expect(r.drawdowns[0]).toMatchObject({ peakIndex: 3, troughIndex: 4, recoveryIndex: 6, length: 3 });
    expect(r.monthly).toBeUndefined();
    expect(r.benchmark).toBeUndefined();
  });

  it('accepts returns and agrees with the equity form', () => {
    const fromEquity = performanceReport({ equity });
    const fromReturns = performanceReport({ returns: returnsFromEquity(equity) });
    expect(fromReturns.sharpe).toBeCloseTo(fromEquity.sharpe, 12);
    expect(fromReturns.maxDrawdown).toBeCloseTo(fromEquity.maxDrawdown, 12);
  });

  it('reports an open drawdown and a current drawdown', () => {
    const r = performanceReport({ equity: [100, 120, 90, 100] });
    expect(r.currentDrawdown).toBeCloseTo(100 / 120 - 1, 12);
    expect(r.drawdowns[0].recoveryIndex).toBe(-1);
    expect(formatPerformanceReport(r)).toContain('open');
  });

  it('uses dates for the monthly table, drawdown dates and frequency', () => {
    const dates = weekdays(new Date(Date.UTC(2024, 0, 1)), 300);
    const z = normalRng(21);
    const returns = dates.map(() => 0.0004 + 0.01 * z());
    const r = performanceReport({ returns, dates, riskFreeRate: 0.03 });
    expect(r.periodsPerYear).toBe(252);
    expect(r.start).toEqual(dates[0]);
    expect(r.end).toEqual(dates[dates.length - 1]);
    expect(r.monthly!.map((m) => m.year)).toEqual([2024, 2025]);
    expect(r.monthly![0].months.every((m) => m !== null)).toBe(true);
    const compounded = r.monthly!.reduce((acc, row) => acc * (1 + row.total), 1) - 1;
    expect(compounded).toBeCloseTo(r.totalReturn, 10);
    expect(r.drawdowns[0].troughDate).toBeInstanceOf(Date);
    expect(r.drawdowns.length).toBeLessThanOrEqual(5);
  });

  it('compares against a benchmark', () => {
    const z = normalRng(8);
    const bench = Array.from({ length: 500 }, () => 0.01 * z());
    const strat = bench.map((b) => 0.8 * b + 0.0002);
    const r = performanceReport({ returns: strat, benchmarkReturns: bench });
    expect(r.benchmark!.beta).toBeCloseTo(0.8, 10);
    expect(r.benchmark!.correlation).toBeCloseTo(1, 10);
    expect(r.benchmark!.alpha).toBeCloseTo(0.0002 * 252, 8);
    expect(r.benchmark!.upCapture).toBeLessThan(1);
    expect(r.benchmark!.downCapture).toBeLessThan(1);
    expect(formatPerformanceReport(r)).toContain('Information ratio');
  });

  it('validates its inputs', () => {
    expect(() => performanceReport({})).toThrow();
    expect(() => performanceReport({ equity: [1] })).toThrow();
    expect(() => performanceReport({ equity: [1, 2], dates: [new Date()] })).toThrow(RangeError);
    expect(() => performanceReport({ returns: [0.1], dates: [] })).toThrow(RangeError);
    expect(() => performanceReport({ returns: [0.1, 0.2], benchmarkReturns: [0.1] })).toThrow(RangeError);
  });

  it('formats a readable text block', () => {
    const dates = weekdays(new Date(Date.UTC(2024, 0, 1)), equity.length);
    const text = formatPerformanceReport(performanceReport({ equity, dates }));
    expect(text).toContain('Total return      11.00%');
    expect(text).toContain('Worst drawdowns');
    expect(text).toContain('Monthly returns (%)');
    expect(text).toMatch(/^Period\s+2024-01-01 to 2024-01-10/);
  });

  it('prints inf and n/a for non-finite values', () => {
    const text = formatPerformanceReport(performanceReport({ equity: [1, 1.1, 1.2] }));
    expect(text).toContain('Profit factor     inf');
  });
});

describe('monthlyReturns and inferPeriodsPerYear', () => {
  it('compounds returns by calendar month', () => {
    const dates = [new Date('2024-01-15'), new Date('2024-01-31'), new Date('2024-03-01')];
    const rows = monthlyReturns([0.1, 0.1, -0.05], dates);
    expect(rows).toHaveLength(1);
    expect(rows[0].months[0]).toBeCloseTo(0.21, 12);
    expect(rows[0].months[1]).toBeNull();
    expect(rows[0].months[2]).toBeCloseTo(-0.05, 12);
    expect(rows[0].total).toBeCloseTo(1.21 * 0.95 - 1, 12);
    expect(() => monthlyReturns([0.1], [])).toThrow(RangeError);
  });

  it('infers common sampling frequencies', () => {
    const step = (days: number, n = 10) => Array.from({ length: n }, (_, i) => new Date(Date.UTC(2024, 0, 1) + i * days * 86_400_000));
    expect(inferPeriodsPerYear(weekdays(new Date(Date.UTC(2024, 0, 1)), 30))).toBe(252);
    expect(inferPeriodsPerYear(step(1, 30))).toBe(365);
    expect(inferPeriodsPerYear(step(7))).toBe(52);
    expect(inferPeriodsPerYear(step(30))).toBe(12);
    expect(inferPeriodsPerYear(step(91))).toBe(4);
    expect(inferPeriodsPerYear(step(365))).toBe(1);
    expect(inferPeriodsPerYear(step(1, 2))).toBe(252);
  });
});

describe('rolling metrics after a volatile stretch', () => {
  it('report exactly zero volatility for a flat window that follows large values', () => {
    const returns = [0.05, -0.04, 0.03, -0.06, 0.02, ...new Array(30).fill(0)];
    const vol = rollingVolatility(returns, 10);
    const sharpe = rollingSharpe(returns, 10, 0.03);
    expect(vol[returns.length - 1]).toBe(0);
    expect(sharpe[returns.length - 1]).toBe(0);
    const bench = returns.map((r, i) => (i % 2 ? r : -r));
    expect(rollingBeta(returns, bench, 10)[returns.length - 1]).toBe(0);
    expect(rollingCorrelation(returns, bench, 10)[returns.length - 1]).toBe(0);
  });
});
