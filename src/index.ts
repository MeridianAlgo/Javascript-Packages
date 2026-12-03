// Core
export * from './core';

// Utils
export { MathUtils, StatUtils, TimeUtils } from './utils';

// Indicators
export * from './indicators';
export { AdvancedMath } from './indicators/advanced-math';
export { KalmanFilter } from './indicators/ml';

// Data
export * from './data';

// Strategies
export * from './strategies';

// Backtesting
export * from './backtest';

// Risk Management
export { RiskMetrics } from './risk/metrics';
// Exported under both names: `PerformanceMetrics` is the class's own name and
// what the documentation uses; `RiskPerformanceMetrics` is kept for callers who
// already import the disambiguated alias.
export {
  PerformanceMetrics,
  PerformanceMetrics as RiskPerformanceMetrics,
} from './risk/performance';
export { StressTesting } from './risk/stress-testing';
export { PerformanceAttribution } from './risk/attribution';
export * from './risk/advanced';
export * from './risk/stress-scenarios';
export * from './risk/risk-budgeting';
export * from './risk/brinson';
export * from './risk/factor-models';
export * from './risk/benchmark-analytics';
export * from './risk/cppi';
export * from './risk/tail-risk';

// Portfolio Optimization
export { MeanVarianceOptimizer } from './portfolio/mean-variance';
export { RiskParityOptimizer } from './portfolio/risk-parity';
export { BlackLittermanModel } from './portfolio/black-litterman';
export { hrpAllocate } from './portfolio/hrp';
export {
  kellyBet,
  kellyContinuous,
  kellyMultiAsset,
  fractionalKelly,
} from './portfolio/kelly';

// Optimization
export { GridSearchOptimizer, RandomSearchOptimizer } from './optimize';

// Execution
export * from './execution';

// Finance (TVM, Bonds)
export * from './finance';

// Options (Black-Scholes, IV, binomial trees, exotics, OptionChain)
export * from './options';

// Interest rates (discount curves, swaps, FRAs, bootstrapping)
export * from './rates';

// FX (covered interest parity, cross rates, carry, Garman-Kohlhagen)
export * from './fx';

// Stochastic models (GBM, Heston, Merton, CIR, Monte Carlo)
export * from './stochastic';

// Yield Curves (Nelson-Siegel)
export * from './curves';

// Credit Risk (Merton structural, CDS, Z-spread, expected loss)
export * from './credit';

// GARCH (1,1), EGARCH, GJR-GARCH
export * from './garch';

// Range-based volatility estimators (Parkinson, GK, RS, YZ, HAR-RV)
export * from './indicators/range-vol';

// Microstructure (order book, spread estimators, market impact)
export * from './microstructure';

// Machine learning (LSTM/GRU forward pass, walk-forward, features, HMM regimes)
export * from './ml';

// Time-series models (ARIMA, linear regression)
export * from './models';

// Performance reporting (tear sheets, monthly returns, rolling metrics)
export * from './report';
