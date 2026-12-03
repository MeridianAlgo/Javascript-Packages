# Performance Reports

The `report` module turns an equity curve or a return series into the statistics most people want after a backtest. Everything here is exported from the package root.

```typescript
import { performanceReport, formatPerformanceReport } from 'meridianalgo';

const report = performanceReport({
  equity: result.equity.map((e) => e.equity),
  dates: result.equity.map((e) => e.ts),
  riskFreeRate: 0.04,
});
console.log(formatPerformanceReport(report));
```

## `performanceReport(input)`

| Input field | Type | Notes |
| --- | --- | --- |
| `equity` | `number[]` | Portfolio values. Give this or `returns`. |
| `returns` | `number[]` | Simple period returns. Give this or `equity`. |
| `dates` | `Date[]` | Optional. One per equity point, or one per return (the end of each period). Enables the monthly table, dated drawdowns and frequency inference. |
| `benchmarkReturns` | `number[]` | Optional. Benchmark simple returns aligned with the strategy's returns. |
| `riskFreeRate` | `number` | Annual rate, default 0. Divided by `periodsPerYear` for per-period use. |
| `periodsPerYear` | `number` | Default: inferred from `dates` (252 weekday-daily, 365 daily with weekends, 52, 12, 4, 1), else 252. |
| `topDrawdowns` | `number` | How many drawdowns to list. Default 5. |

### Output

| Field | Definition |
| --- | --- |
| `totalReturn` | Compounded return over the whole series. |
| `cagr` | `(1 + totalReturn)^(periodsPerYear / periods) - 1`. |
| `volatility` | Sample standard deviation of returns times `sqrt(periodsPerYear)`. |
| `sharpe` | `(mean - rf) / sd * sqrt(periodsPerYear)`, per-period inputs. |
| `sortino` | Mean excess return over downside deviation below the risk-free rate, annualised. Downside deviation averages over all periods, not just losing ones. |
| `calmar` | `cagr / abs(maxDrawdown)`. |
| `maxDrawdown` | Largest peak-to-trough fall, as a negative fraction. |
| `longestDrawdown` | Longest time spent below a previous peak, in periods. |
| `currentDrawdown` | Distance of the last value below the running peak. |
| `bestPeriod`, `worstPeriod` | Largest and smallest single-period return. |
| `winRate` | Share of periods with a positive return. |
| `profitFactor` | Sum of gains over sum of losses. `Infinity` with no losses. |
| `averageWin`, `averageLoss` | Mean positive and mean negative period return. |
| `skewness`, `excessKurtosis` | Bias-adjusted sample moments (same as Excel `SKEW` and `KURT`). |
| `var95` | Historical 95% value at risk: the 5th percentile period return (linear interpolation). |
| `cvar95` | Mean of the returns at or below `var95`. |
| `drawdowns` | Deepest drawdowns, each with `depth`, `peakIndex`, `troughIndex`, `recoveryIndex` (-1 if still open), `length` and, when dates are given, `peakDate`, `troughDate`, `recoveryDate`. |
| `monthly` | With dates: one row per year with twelve monthly returns (`null` where there is no data) and the compounded `total`. Months are UTC. |
| `benchmark` | With `benchmarkReturns`: `beta`, annualised Jensen `alpha`, `correlation`, `trackingError`, `informationRatio`, `upCapture`, `downCapture`, `battingAverage`, `benchmarkTotalReturn`, `benchmarkCagr`. |

## `formatPerformanceReport(report)`

Returns the report as aligned plain text: a statistics block, a drawdown table and, when available, the monthly returns grid. Non-finite values print as `inf`, `-inf` or `n/a`.

## Return helpers

| Function | Description |
| --- | --- |
| `returnsFromEquity(equity)` | Simple returns, length `n - 1`. |
| `equityFromReturns(returns, start = 1)` | Compounded curve, length `n + 1`. |
| `totalReturn(returns)` | Compounded total return. |
| `annualizedReturn(returns, periodsPerYear = 252)` | Geometric annualised return. Returns -1 if the series is wiped out. |
| `annualizedVolatility(returns, periodsPerYear = 252)` | Annualised sample standard deviation. |
| `annualizedDownsideDeviation(returns, target = 0, periodsPerYear = 252)` | Root mean square of shortfalls below `target`, annualised. |
| `monthlyReturns(returns, dates)` | The monthly table on its own. |
| `inferPeriodsPerYear(dates)` | The frequency guess used by `performanceReport`. |

## Rolling metrics

All return an array the same length as the input with `NaN` before the first full window, and run in `O(n)` regardless of window size. Windows that contain a `NaN` produce `NaN`.

| Function | Description |
| --- | --- |
| `rollingVolatility(returns, window, periodsPerYear = 252)` | Annualised volatility. |
| `rollingSharpe(returns, window, riskFreeRate = 0, periodsPerYear = 252)` | Annualised Sharpe; 0 for a window with zero volatility. |
| `rollingBeta(returns, benchmark, window)` | Covariance over benchmark variance. |
| `rollingCorrelation(x, y, window)` | Pearson correlation, clamped to [-1, 1]. |
| `rollingMaxDrawdown(equity, window)` | Worst drawdown within each trailing window. |

The running sums used for speed can lose precision when a volatile stretch is followed by a flat one. When a window's variance falls to within rounding distance of zero, it is recomputed exactly, so a run of identical returns reports a volatility of exactly 0 rather than a tiny positive number.
