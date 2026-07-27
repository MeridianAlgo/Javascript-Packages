# What's Next? (Roadmap)

Here is what is on the horizon for MeridianAlgo. Dates are intentions, not
commitments.

## Recently shipped (3.15)

- Interest-rate module: discount curves, swap pricing and DV01, curve
  bootstrapping, FRAs.
- FX module: covered interest parity, cross rates, carry, Garman-Kohlhagen.
- American exercise via binomial trees, plus barrier, digital and Asian options.
- Linear-time rolling windows across the indicator library.

## Short-Term (Q3-Q4 2026)

- **Day-count conventions and schedules** for the rates module (30/360, ACT/365,
  business-day adjustment), plus dual-curve (OIS) discounting.
- **Volatility surfaces**: SABR and SVI fitting on top of the existing implied
  volatility solvers.
- **WebAssembly (WASM) Core**: Compiling performance-critical math routines
  (Kalman Filter, Optimization) to WASM for even faster execution.
- **Data Connector Expansion**: Native support for QuestDB and InfluxDB.

## Mid-Term (2027)

- **Deep Learning Integration**: Integration with TensorFlow.js and Transformers.js for sentiment analysis and price prediction.
- **Event-Driven Engine**: A new, high-concurrency event-based engine for live trading with microsecond latency.
- **Institutional Execution**: Multi-venue smart order routing and iceberg orders.

## Long-Term (2028+)

- **MeridianAlgo Cloud**: A hosted platform for running and monitoring institutional-grade trading bots.
- **Distributed Backtesting**: Scale simulations across a cluster of Node.js workers.

---

Have a feature request? [Open an issue](https://github.com/MeridianAlgo/Javascript-Packages/issues)!
