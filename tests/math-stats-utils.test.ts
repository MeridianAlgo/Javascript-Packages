import { describe, it, expect } from '@jest/globals';
import { MathUtils } from '../src/utils/math';
import { StatUtils } from '../src/utils/stats';
import { mulberry32, normalRng } from '../src/stochastic/rng';

describe('MathUtils', () => {
  const data = [10, 20, 30, 40, 50];

  it('computes mean, variance and standard deviation', () => {
    expect(MathUtils.mean(data)).toBe(30);
    expect(MathUtils.variance(data)).toBe(250);
    expect(MathUtils.variance(data, false)).toBe(200);
    expect(MathUtils.std(data)).toBeCloseTo(15.8114, 4);
  });

  it('returns 0 instead of NaN for degenerate samples', () => {
    expect(MathUtils.mean([])).toBe(0);
    expect(MathUtils.variance([5])).toBe(0);
    expect(MathUtils.std([5])).toBe(0);
    expect(MathUtils.variance([5], false)).toBe(0);
    expect(MathUtils.covariance([1], [2])).toBe(0);
  });

  it('matches Excel SKEW and KURT on the documented example', () => {
    const x = [3, 4, 5, 2, 3, 4, 5, 6, 4, 7];
    expect(MathUtils.skewness(x)).toBeCloseTo(0.359543, 6);
    expect(MathUtils.kurtosis(x)).toBeCloseTo(-0.151799637, 8);
  });

  it('gives zero skew for symmetric data and -1.2 kurtosis for a uniform grid', () => {
    expect(MathUtils.skewness(data)).toBeCloseTo(0, 12);
    expect(MathUtils.kurtosis(data)).toBeCloseTo(-1.2, 12);
    expect(MathUtils.skewness([1, 1, 1])).toBe(0);
    expect(MathUtils.kurtosis([2, 2, 2, 2])).toBe(0);
  });

  it('computes correlation and covariance', () => {
    const y = data.map((v) => v * 2 + 1);
    expect(MathUtils.correlation(data, y)).toBeCloseTo(1, 12);
    expect(MathUtils.correlation(data, y.map((v) => -v))).toBeCloseTo(-1, 12);
    expect(MathUtils.covariance(data, y)).toBeCloseTo(500, 10);
    expect(MathUtils.correlation([1, 2], [1])).toBe(0);
    expect(MathUtils.correlation([1, 1, 1], [1, 2, 3])).toBe(0);
  });

  it('interpolates percentiles and finds the median and mode', () => {
    expect(MathUtils.percentile(data, 0)).toBe(10);
    expect(MathUtils.percentile(data, 1)).toBe(50);
    expect(MathUtils.percentile(data, 0.25)).toBe(20);
    expect(MathUtils.percentile([1, 2], 0.5)).toBe(1.5);
    expect(MathUtils.median([3, 1, 2])).toBe(2);
    expect(MathUtils.mode([1, 2, 2, 3])).toBe(2);
    expect(MathUtils.mode([])).toBe(0);
    expect(() => MathUtils.percentile(data, 1.5)).toThrow();
  });

  it('has working small helpers', () => {
    expect(MathUtils.lerp(0, 10, 0.25)).toBe(2.5);
    expect(MathUtils.clamp(15, 0, 10)).toBe(10);
    expect(MathUtils.clamp(-1, 0, 10)).toBe(0);
    expect(MathUtils.sum([1, 2, 3])).toBe(6);
    expect(MathUtils.product([1, 2, 3, 4])).toBe(24);
    expect(MathUtils.cumsum([1, 2, 3])).toEqual([1, 3, 6]);
    expect(MathUtils.cumprod([1, 2, 3])).toEqual([1, 2, 6]);
  });
});

describe('StatUtils', () => {
  it('evaluates the normal CDF and PDF', () => {
    expect(StatUtils.normalCDF(0)).toBeCloseTo(0.5, 7);
    expect(StatUtils.normalCDF(1.96)).toBeCloseTo(0.975, 4);
    expect(StatUtils.normalCDF(-1.96)).toBeCloseTo(0.025, 4);
    expect(StatUtils.normalPDF(0)).toBeCloseTo(1 / Math.sqrt(2 * Math.PI), 12);
  });

  it('inverts the normal CDF in all three regions', () => {
    for (const p of [0.001, 0.01, 0.2, 0.5, 0.8, 0.99, 0.999]) {
      expect(StatUtils.normalCDF(StatUtils.normalInv(p))).toBeCloseTo(p, 6);
    }
    expect(() => StatUtils.normalInv(0)).toThrow();
    expect(() => StatUtils.normalInv(1)).toThrow();
  });

  it('computes the pooled two-sample t statistic', () => {
    expect(StatUtils.tTest([10, 12, 9, 11, 10], [14, 15, 13, 16, 14])).toBeCloseTo(-5.547002, 5);
    expect(StatUtils.tTest([1, 1], [1, 1])).toBe(0);
    expect(() => StatUtils.tTest([1], [1, 2])).toThrow();
  });

  it('computes chi-square and skips zero expectations', () => {
    expect(StatUtils.chiSquare([10, 20, 30], [20, 20, 20])).toBe(10);
    expect(StatUtils.chiSquare([5, 5], [0, 5])).toBe(0);
    expect(() => StatUtils.chiSquare([1], [1, 2])).toThrow();
  });

  it('scores normal data low and skewed data high on Jarque-Bera', () => {
    const z = normalRng(7);
    const normal = Array.from({ length: 2000 }, () => z());
    const skewed = normal.map((v) => Math.exp(v));
    expect(StatUtils.jarqueBera(normal)).toBeLessThan(10);
    expect(StatUtils.jarqueBera(skewed)).toBeGreaterThan(1000);
    expect(StatUtils.jarqueBera([1, 2, 3])).toBe(0);
    expect(StatUtils.jarqueBera([4, 4, 4, 4, 4])).toBe(0);
  });

  it('separates a stationary series from a random walk with the ADF statistic', () => {
    const z = normalRng(11);
    const noise = Array.from({ length: 500 }, () => z());
    const walk = MathUtils.cumsum(noise);
    expect(StatUtils.adfTest(noise)).toBeLessThan(-10);
    expect(StatUtils.adfTest(walk)).toBeGreaterThan(-3.5);
    expect(StatUtils.adfTest([1, 2])).toBe(0);
  });

  it('produces reproducible bootstrap intervals with a seeded generator', () => {
    const data = Array.from({ length: 100 }, (_, i) => i);
    const a = StatUtils.bootstrap(data, MathUtils.mean, 500, 0.9, mulberry32(3));
    const b = StatUtils.bootstrap(data, MathUtils.mean, 500, 0.9, mulberry32(3));
    expect(a).toEqual(b);
    expect(a.lower).toBeLessThan(49.5);
    expect(a.upper).toBeGreaterThan(49.5);
    expect(a.mean).toBeCloseTo(49.5, 0);
  });

  it('validates bootstrap arguments', () => {
    expect(() => StatUtils.bootstrap([], MathUtils.mean)).toThrow();
    expect(() => StatUtils.bootstrap([1, 2], MathUtils.mean, 0)).toThrow();
    expect(() => StatUtils.bootstrap([1, 2], MathUtils.mean, 10, 1)).toThrow();
  });
});
