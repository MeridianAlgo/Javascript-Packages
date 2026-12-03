import { describe, it, expect } from '@jest/globals';
import * as root from '../src';

describe('package root exports', () => {
  it.each([
    // long-standing API
    'Indicators',
    'TimeBasedEngine',
    'RiskMetrics',
    'PerformanceMetrics',
    'RiskPerformanceMetrics',
    'MathUtils',
    'StatUtils',
    'TimeUtils',
    'blackScholesPrice',
    'hrpAllocate',
    'YahooAdapter',
    // models, now reachable from the root
    'ARIMAModel',
    'LinearRegressionModel',
    // CSV and reporting
    'parseBarsCsv',
    'barsToCsv',
    'readBarsCsv',
    'writeBarsCsv',
    'performanceReport',
    'formatPerformanceReport',
    'monthlyReturns',
    'rollingSharpe',
    'rollingVolatility',
    'rollingBeta',
    'rollingCorrelation',
    'rollingMaxDrawdown',
    'returnsFromEquity',
    'equityFromReturns',
    'annualizedReturn',
    'annualizedVolatility',
  ])('exports %s', (name) => {
    expect((root as Record<string, unknown>)[name]).toBeDefined();
  });

  it('keeps PerformanceMetrics and its alias identical', () => {
    expect(root.RiskPerformanceMetrics).toBe(root.PerformanceMetrics);
  });
});
