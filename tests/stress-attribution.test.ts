import { describe, it, expect } from '@jest/globals';
import { StressTesting } from '../src/risk/stress-testing';
import { PerformanceAttribution } from '../src/risk/attribution';
import { PerformanceMetrics } from '../src/risk/performance';
import { mulberry32 } from '../src/stochastic/rng';
import { Position } from '../src/core';

const pos = (symbol: string, qty: number, avgPrice: number, marketValue = 0): Position => ({
  symbol,
  qty,
  avgPrice,
  marketValue,
  unrealizedPnl: 0,
  realizedPnl: 0,
});

describe('StressTesting.scenario', () => {
  it('shocks positions at market value when it is set', () => {
    const portfolio = [pos('AAPL', 10, 100, 1500), pos('MSFT', 5, 200, 1000)];
    const r = StressTesting.scenario(portfolio, { AAPL: -0.2, MSFT: 0.1 });
    expect(r.breakdown.AAPL).toBeCloseTo(-300);
    expect(r.breakdown.MSFT).toBeCloseTo(100);
    expect(r.pnl).toBeCloseTo(-200);
    expect(r.newValue).toBeCloseTo(2300);
  });

  it('falls back to qty * avgPrice and leaves unshocked symbols alone', () => {
    const r = StressTesting.scenario([pos('X', 10, 50), pos('Y', 1, 10)], { X: -0.5 });
    expect(r.pnl).toBeCloseTo(-250);
    expect(r.breakdown.Y).toBe(0);
    expect(r.newValue).toBeCloseTo(260);
  });

  it('runs historical events through the same path', () => {
    const r = StressTesting.historical([pos('SPY', 1, 400)], { date: new Date('2020-03-16'), returns: { SPY: -0.12 } });
    expect(r.pnl).toBeCloseTo(-48);
  });
});

describe('StressTesting.monteCarlo', () => {
  const portfolio = [pos('A', 100, 10), pos('B', 50, 20)];
  const corr = [
    [1, 0.5],
    [0.5, 1],
  ];

  it('is reproducible with a seeded generator and orders its outputs', () => {
    const a = StressTesting.monteCarlo(portfolio, { A: 0, B: 0 }, { A: 0.02, B: 0.03 }, corr, 2000, 1, mulberry32(1));
    const b = StressTesting.monteCarlo(portfolio, { A: 0, B: 0 }, { A: 0.02, B: 0.03 }, corr, 2000, 1, mulberry32(1));
    expect(a.var95).toBe(b.var95);
    expect(a.worstCase).toBeLessThanOrEqual(a.cvar95);
    expect(a.cvar95).toBeLessThanOrEqual(a.var95);
    expect(a.var95).toBeLessThan(0);
    expect(a.bestCase).toBeGreaterThan(0);
  });

  it('matches the analytic 5% quantile of a normal P&L', () => {
    // Portfolio sd = sqrt(20^2 + 30^2 + 2*0.5*20*30) = sqrt(1900)
    const r = StressTesting.monteCarlo(portfolio, { A: 0, B: 0 }, { A: 0.02, B: 0.03 }, corr, 20000, 1, mulberry32(9));
    expect(r.var95).toBeCloseTo(-1.6449 * Math.sqrt(1900), -1);
  });

  it('returns a finite CVaR even for tiny simulation counts', () => {
    const r = StressTesting.monteCarlo(portfolio, {}, { A: 0.02, B: 0.03 }, corr, 5, 1, mulberry32(2));
    expect(Number.isFinite(r.cvar95)).toBe(true);
  });

  it('validates its inputs', () => {
    expect(() => StressTesting.monteCarlo(portfolio, {}, {}, corr, 0, 1)).toThrow();
    expect(() => StressTesting.monteCarlo(portfolio, {}, {}, [[1]], 10, 1)).toThrow();
  });
});

describe('PerformanceAttribution', () => {
  it('estimates single-factor betas and ignores mismatched or flat factors', () => {
    const market = [0.01, -0.02, 0.015, 0.005, -0.01];
    const returns = market.map((m) => 1.5 * m + 0.001);
    const exposures = PerformanceAttribution.factorExposure(returns, {
      market,
      short: [0.01, 0.02],
      flat: [0, 0, 0, 0, 0],
    });
    expect(exposures.market).toBeCloseTo(1.5, 10);
    expect(exposures.short).toBeUndefined();
    expect(exposures.flat).toBe(0);
  });

  it('decomposes active return so the effects add up', () => {
    const pw = { tech: 0.6, energy: 0.4 };
    const pr = { tech: 0.1, energy: 0.02 };
    const bw = { tech: 0.5, energy: 0.5 };
    const br = { tech: 0.08, energy: 0.03 };
    const r = PerformanceAttribution.brinsonAttribution(pw, pr, bw, br);
    const portfolio = 0.6 * 0.1 + 0.4 * 0.02;
    const benchmark = 0.5 * 0.08 + 0.5 * 0.03;
    expect(r.total).toBeCloseTo(portfolio - benchmark, 12);
    expect(r.allocation).toBeCloseTo(0.1 * (0.08 - 0.055) + -0.1 * (0.03 - 0.055), 12);
  });

  it('computes contribution to return by market-value weight', () => {
    const c = PerformanceAttribution.contributionToReturn(
      [pos('A', 1, 1, 750), pos('B', 1, 1, 250)],
      { A: 0.1, B: -0.2 }
    );
    expect(c.A).toBeCloseTo(0.075);
    expect(c.B).toBeCloseTo(-0.05);
  });

  it('splits portfolio volatility into contributions that sum to the total', () => {
    const cov = [
      [0.04, 0.006],
      [0.006, 0.09],
    ];
    const positions = [pos('A', 1, 1, 600), pos('B', 1, 1, 400)];
    const c = PerformanceAttribution.contributionToRisk(positions, cov, ['A', 'B']);
    const w = [0.6, 0.4];
    const vol = Math.sqrt(w[0] ** 2 * 0.04 + w[1] ** 2 * 0.09 + 2 * w[0] * w[1] * 0.006);
    expect(c.A + c.B).toBeCloseTo(vol, 12);
    expect(PerformanceAttribution.contributionToRisk([], cov, ['A', 'B'])).toEqual({ A: 0, B: 0 });
  });
});

describe('PerformanceMetrics', () => {
  const returns = [0.01, -0.005, 0.02, -0.01, 0.015, 0.003, -0.002];
  const equity = [100];
  for (const r of returns) equity.push(equity[equity.length - 1] * (1 + r));

  it('annualises Sharpe and Sortino with sqrt(252)', () => {
    const daily = PerformanceMetrics.sharpeRatio(returns, 0, false);
    expect(PerformanceMetrics.sharpeRatio(returns)).toBeCloseTo(daily * Math.sqrt(252), 10);
    expect(PerformanceMetrics.sortinoRatio(returns)).toBeGreaterThan(PerformanceMetrics.sharpeRatio(returns));
    expect(PerformanceMetrics.sharpeRatio([0.01, 0.01])).toBe(0);
  });

  it('computes trade statistics', () => {
    expect(PerformanceMetrics.winRate(returns)).toBeCloseTo(4 / 7);
    expect(PerformanceMetrics.profitFactor(returns)).toBeCloseTo(0.048 / 0.017, 10);
    expect(PerformanceMetrics.profitFactor([0.01])).toBe(Infinity);
    expect(PerformanceMetrics.avgWinLoss(returns)).toBeCloseTo((0.048 / 4) / (0.017 / 3), 10);
    expect(PerformanceMetrics.payoffRatio(returns)).toBe(PerformanceMetrics.avgWinLoss(returns));
    expect(PerformanceMetrics.avgWinLoss([0.01])).toBe(0);
    expect(PerformanceMetrics.omegaRatio(returns)).toBeCloseTo(0.048 / 0.017, 10);
    expect(PerformanceMetrics.omegaRatio([0.01])).toBe(Infinity);
    expect(PerformanceMetrics.winRate([])).toBe(0);
  });

  it('computes expectancy in units of average loss', () => {
    const wr = 4 / 7;
    expect(PerformanceMetrics.expectancy(returns)).toBeCloseTo(wr * PerformanceMetrics.avgWinLoss(returns) - (1 - wr), 10);
  });

  it('computes drawdown-based ratios from the equity curve', () => {
    expect(PerformanceMetrics.calmarRatio(returns, equity)).toBeGreaterThan(0);
    expect(PerformanceMetrics.recoveryFactor(returns, equity)).toBeGreaterThan(0);
    expect(PerformanceMetrics.calmarRatio([0.01], [1, 1.01])).toBe(0);
    expect(PerformanceMetrics.recoveryFactor([0.01], [1, 1.01])).toBe(0);
  });

  it('computes benchmark-relative alpha and information ratio', () => {
    const bench = returns.map((r) => r * 0.5);
    expect(PerformanceMetrics.informationRatio(returns, bench)).toBeGreaterThan(0);
    expect(() => PerformanceMetrics.informationRatio(returns, [0.01])).toThrow();
    expect(PerformanceMetrics.informationRatio(returns, returns)).toBe(0);
    // returns = 2 * bench exactly, so beta = 2 and alpha = 0
    expect(PerformanceMetrics.alpha(returns, bench, 0, false)).toBeCloseTo(0, 12);
  });
});
