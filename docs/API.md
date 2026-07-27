# API Reference

A map of the public surface: every module, what it exports, and where the
detailed guide lives. All symbols listed here are importable from the package
root.

```ts
import { Indicators, TimeBasedEngine, parSwapRate } from 'meridianalgo';
```

Every module can also be imported directly from its subpath (for example
`meridianalgo/dist/options`) when you want to avoid pulling in the market-data
adapters.

## Contents

| Module | Exports | Guide |
|---|---|---|
| [Core](#core) | Types, config, logger, plugin registry, errors | [CORE.md](./CORE.md) |
| [Indicators](#indicators) | `Indicators`, category namespaces, standalone functions | [INDICATORS.md](./INDICATORS.md) |
| [Patterns](#candlestick-patterns) | 15 candlestick detectors | [INDICATORS-PATTERNS.md](./INDICATORS-PATTERNS.md) |
| [Streaming](#streaming-indicators) | `StreamingSMA`/`EMA`/`RSI`/`MACD`/`Bollinger` | [STREAMING.md](./STREAMING.md) |
| [Data](#data-adapters) | Yahoo, Binance, Alpaca, Polygon, `DataManager` | [DATA.md](./DATA.md) |
| [Backtesting](#backtesting) | `TimeBasedEngine`, cost models | [BACKTEST.md](./BACKTEST.md) |
| [Strategies](#strategies) | Mean-reversion, momentum, trend, pairs, composer | [STRATEGIES.md](./STRATEGIES.md) |
| [Risk](#risk-management) | VaR/CVaR, drawdown, ratios, stress testing, attribution | [RISK-MANAGEMENT.md](./RISK-MANAGEMENT.md) |
| [Portfolio](#portfolio-optimization) | Mean-variance, Black-Litterman, risk parity, HRP, Kelly | [PORTFOLIO.md](./PORTFOLIO.md) |
| [Options](#options) | Black-Scholes, Greeks, implied vol, trees, exotics | [OPTIONS.md](./OPTIONS.md) |
| [Rates](#interest-rates) | Discount curves, swaps, FRAs | [RATES.md](./RATES.md) |
| [FX](#foreign-exchange) | Parity forwards, cross rates, carry, currency options | [FX.md](./FX.md) |
| [Fixed income](#fixed-income) | TVM, bonds, duration, convexity, yield curves | [FINANCE.md](./FINANCE.md) |
| [Credit](#credit) | Merton, CDS, Z-spread, expected loss | [CREDIT.md](./CREDIT.md) |
| [Stochastic](#stochastic-models) | GBM, Heston, CIR, jumps, Monte Carlo | [STOCHASTIC.md](./STOCHASTIC.md) |
| [Volatility](#volatility-models) | GARCH family, range estimators | [GARCH.md](./GARCH.md) |
| [Execution](#execution) | VWAP/TWAP/POV/Almgren-Chriss, paper broker | [EXECUTION.md](./EXECUTION.md) |
| [Microstructure](#microstructure) | Order book, spreads, market impact | [MICROSTRUCTURE.md](./MICROSTRUCTURE.md) |
| [Machine learning](#machine-learning) | LSTM/GRU, walk-forward, HMM regimes | [ML.md](./ML.md) |
| [Optimization](#parameter-optimization) | Grid and random search | [OPTIMIZE.md](./OPTIMIZE.md) |
| [Utilities](#utilities) | Math, stats, time | [UTILS.md](./UTILS.md) |

---

## Core

- `Meridian`, `createMeridian` — the plugin host. Register custom indicators,
  strategies, data sources and brokers through `MeridianPlugin`.
- `ConsoleLogger` (and the `Logger` interface) plus `MeridianConfig` for global
  configuration.
- Error types: `MeridianError` and module-specific subclasses such as
  `IndicatorError` and `StrategyError`.

## Indicators

`Indicators` is the classic-TA namespace. Every method takes plain arrays and
returns NaN-padded arrays of the same length.

```ts
Indicators.sma(close, 20);
Indicators.ema(close, 12);
Indicators.rsi(close, 14);
Indicators.macd(close, 12, 26, 9);          // { macd, signal, histogram }
Indicators.bollingerBands(close, 20, 2);    // { upper, middle, lower }
Indicators.atr(high, low, close, 14);
Indicators.stochastic(high, low, close, 14, 3);
Indicators.adx(high, low, close, 14);
Indicators.parabolicSAR(high, low);
```

Also on `Indicators`: `wma`, `dema`, `tema`, `kama`, `t3`, `movingAverage`,
`volumeMA`, `obv`, `donchianChannels`, `priceChannels`, `williamsR`, `cci`.

Category namespaces group the rest:

- `MomentumIndicators` — `roc`, `momentum`, `cmo`, `rvi`, `ppo`, `pvo`, `dpo`,
  `chandeForecastOscillator`, `coppockCurve`, `kst`, `tsi`.
- `VolumeIndicators` — `vwap`, `vwma`, `mfi`, `cmf`, `vpt`, `nvi`, `pvi`, `emv`,
  `volumeOscillator`, `adLine`.
- `VolatilityIndicators` — `keltnerChannels`, `standardDeviation`, `variance`,
  `averageDeviation`, `historicalVolatility`, `parkinsonVolatility`,
  `garmanKlassVolatility`, `rogersSatchellVolatility`, `yangZhangVolatility`,
  `volatilityRatio`.
- `AdvancedVolatilityIndicators`, `RegimeIndicators`, `MicrostructureIndicators`,
  `FeatureEngineering`, `SeasonalityIndicators`, `PerformanceCalculators`.

Standalone advanced indicators: `ichimoku`, `supertrend`, `donchianChannels`,
`keltnerChannels`, `aroon`, `choppinessIndex`, `connorsRSI`, `massIndex`,
`fisherTransform`, `coppockCurve`, `dpo`, `elderRay`, `pivotPoints`, `vortex`,
`awesomeOscillator`, `ultimateOscillator`, `trix`, `hullMovingAverage`,
`balanceOfPower`.

Rolling-window indicators are `O(n)` in the series length and independent of the
lookback period.

## Candlestick patterns

`detectDoji`, `detectHammer`, `detectShootingStar`, `detectBullishEngulfing`,
`detectBearishEngulfing`, `detectMorningStar`, `detectEveningStar`,
`detectThreeWhiteSoldiers`, `detectThreeBlackCrows`, `detectHangingMan`,
`detectMarubozu`, `detectSpinningTop`, `detectPiercingLine`,
`detectDarkCloudCover`, `detectTweezerTop`, `detectTweezerBottom`, and the
`detectAllPatterns` aggregator.

## Streaming indicators

`StreamingSMA`, `StreamingEMA`, `StreamingRSI`, `StreamingMACD`,
`StreamingBollinger` — each with `nextValue`, `replace` and `reset` for `O(1)`
per-tick updates on live feeds.

## Data adapters

`YahooAdapter`, `BinanceAdapter`, `AlpacaAdapter`, `PolygonAdapter` and
`DataManager` for caching and multi-source orchestration. All implement the same
`ohlcv(symbol, options)` contract, so custom sources can be dropped in through
the plugin registry.

## Backtesting

`TimeBasedEngine` runs event-driven simulations with commission, slippage,
partial fills and custom cost models.

## Strategies

Signal generators `meanReversion`, `momentum`, `trendFollowing`, `pairsTrading`,
plus `StrategyComposer` for multi-strategy ensembles and `PositionSizer` for
sizing rules.

## Risk management

- `RiskMetrics` — `var` (historical/parametric/Monte Carlo), `cvar`,
  `maxDrawdown`, `volatility`, `beta`, `trackingError`, `downsideDeviation`,
  `ulcerIndex`.
- `PerformanceMetrics` (also exported as `RiskPerformanceMetrics`) — Sharpe,
  Sortino, Calmar, information ratio, alpha, win rate, recovery factor.
- Tail risk: `cornishFisherVaR`, `modifiedExpectedShortfall`,
  `adjustedSharpeRatio`, `tailRatio`.
- Stress: `StressTesting`, historical scenario library.
- Attribution: `PerformanceAttribution`, Brinson, CAPM, Fama-French factor
  models, benchmark analytics.
- Wealth protection: CPPI and TIPP.

## Portfolio optimization

`MeanVarianceOptimizer`, `BlackLittermanModel`, `RiskParityOptimizer`,
`hrpAllocate`, and the Kelly family (`kellyBet`, `kellyContinuous`,
`kellyMultiAsset`, `fractionalKelly`).

## Options

- European: `blackScholesPrice`, `blackScholesGreeks`, `higherOrderGreeks`,
  `putCallParity`, `normalCdf`, `normalPdf`.
- Implied vol: `impliedVolatility`, `impliedVolNewton`, `impliedVolBrent`.
- American: `binomialPrice`, `binomialGreeks`, `earlyExercisePremium`.
- Exotics: `barrierOption`, `cashOrNothing`, `assetOrNothing`, `geometricAsian`,
  `arithmeticAsian`.
- Chains: `OptionChain`.

## Interest rates

`DiscountCurve` (`discountFactor`, `zeroRate`, `forwardRate`,
`simpleForwardRate`, `presentValue`, `shift`), `bootstrapSwapCurve`,
`paymentSchedule`, `swapAnnuity`, `parSwapRate`, `swapNpv`, `swapDv01`,
`fraRate`, `fraValue`, `compoundedOvernightRate`.

## Foreign exchange

`fxForward`, `forwardPoints`, `coveredInterestParityDeviation`,
`impliedForeignRate`, `crossRate`, `carryTradeReturn`, `fxForwardValue`,
`fxOptionPrice`, `fxOptionGreeks`.

## Fixed income

TVM: `pv`, `fv`, `pmt`, `nper`, `rate`, `npv`, `irr`, `mirr`, `cagr`,
`amortizationSchedule`. Bonds: `cleanPrice`, `dirtyPrice`, `accruedInterest`,
`yieldToMaturity`, `macaulayDuration`, `modifiedDuration`, `convexity`, `dv01`,
`priceChangeApprox`. Curves: `YieldCurve`, `fitNelsonSiegel`.

## Credit

`mertonStructural`, `impliedAssetVol`, `priceCDS`, `bootstrapHazardCurve`,
`survivalProbability`, `zSpread`, `expectedLoss`, `portfolioExpectedLoss`,
`impliedCreditSpread`, `pdFromSpread`.

## Stochastic models

`GBM`, `Heston`, `MertonJump`, `CIR`, `MonteCarloEngine`, seeded RNG helpers.

## Volatility models

`fitGARCH11`, `fitEGARCH`, `fitGJR` with their `*Variances`, `*NegLogLik` and
`garch11Forecast` helpers, plus the range-based estimators (Parkinson,
Garman-Klass, Rogers-Satchell, Yang-Zhang, HAR-RV).

## Execution

`vwapSchedule`, `twapSchedule`, `povSchedule`,
`implementationShortfallSchedule` (Almgren-Chriss), `almgrenChrissExpectedCost`,
`PaperBroker` and the broker adapter interface.

## Microstructure

Order-book mid/microprice/imbalance, quoted/effective/realized/Roll spread
estimators, square-root and Almgren-Chriss market impact.

## Machine learning

LSTM/GRU forward passes, `walkForward` cross-validation, feature engineering,
Gaussian HMM regime detection (Baum-Welch + Viterbi), `KalmanFilter`, ARIMA and
linear regression.

## Parameter optimization

`GridSearchOptimizer`, `RandomSearchOptimizer`.

## Utilities

`MathUtils`, `StatUtils`, `TimeUtils`, `AdvancedMath`.

---

For runnable end-to-end scripts see the [`examples/`](../examples) directory.
