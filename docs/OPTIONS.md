# Options & Stochastic Models

## Black-Scholes-Merton

European option pricing, full Greeks, put-call parity.

```ts
import { blackScholesPrice, blackScholesGreeks, putCallParity } from 'meridianalgo';

const params = { S: 100, K: 100, T: 1, r: 0.05, sigma: 0.2, q: 0 };
const call = blackScholesPrice(params, 'call');     // 10.4506
const put = blackScholesPrice(params, 'put');       // 5.5735
const greeks = blackScholesGreeks(params, 'call');  // { delta, gamma, theta, vega, rho }
```

`q` (dividend yield) defaults to 0. Theta is per year — divide by 365 for per-day.

## Higher-Order Greeks

Second- and third-order sensitivities for volatility trading and risk management.

```ts
import { higherOrderGreeks } from 'meridianalgo';

const params = { S: 100, K: 105, T: 0.75, r: 0.03, sigma: 0.25, q: 0.01 };
const g = higherOrderGreeks(params, 'call');
// {
//   vanna,   // ∂delta/∂sigma = ∂vega/∂spot
//   charm,   // ∂delta/∂time (delta decay, per year)
//   vomma,   // ∂vega/∂sigma  (a.k.a. volga)
//   veta,    // ∂vega/∂time   (per year)
//   speed,   // ∂gamma/∂spot  (third order)
//   zomma,   // ∂gamma/∂sigma
//   color,   // ∂gamma/∂time  (gamma decay, per year)
//   ultima,  // ∂vomma/∂sigma (third order)
//   dualDelta, // ∂price/∂strike
//   dualGamma, // ∂²price/∂strike²
// }
```

All formulas are the closed-form Black-Scholes-Merton sensitivities (verified
against finite differences). The time-decay Greeks — `charm`, `color`, `veta` —
share a single convention: they are derivatives with respect to **calendar time**
(`∂/∂t`), so a negative value means the corresponding first-order Greek shrinks as
expiry approaches. They are quoted per year; divide by 365 for a per-day estimate.
Degenerate inputs (expired option or non-positive volatility) return all-zero
sensitivities.

## Implied Volatility

```ts
import { impliedVolatility, impliedVolNewton, impliedVolBrent } from 'meridianalgo';

const iv = impliedVolatility(marketPrice, S, K, T, r, 'call');
```

`impliedVolatility` tries Newton-Raphson first (fast), falls back to Brent (robust).

## Binomial Trees (American Exercise)

Cox-Ross-Rubinstein lattice for payoffs where exercise timing matters —
American puts and calls on dividend payers. Inputs match `blackScholesPrice`.

```ts
import { binomialPrice, binomialGreeks, earlyExercisePremium } from 'meridianalgo';

const params = { S: 100, K: 100, T: 1, r: 0.05, sigma: 0.3, q: 0.02 };

binomialPrice(params, 'put', { steps: 1000 });                       // European: 10.12
binomialPrice(params, 'put', { steps: 1000, exercise: 'american' }); // American: 10.47
earlyExercisePremium(params, 'put', { steps: 1000 });                // 0.3492

binomialGreeks(params, 'call', { steps: 1000 });
// { delta, gamma, theta, vega, rho }
```

- `steps` defaults to 500 and must be at least 3; accuracy improves roughly as
  `1 / steps`, so 1000+ steps for pricing and 2000+ to match closed-form values
  to the cent.
- `exercise` defaults to `'european'`, which converges to Black-Scholes.
- Delta, gamma and theta are read off the tree nodes; vega and rho are central
  finite differences, on the same per-unit scale as `blackScholesGreeks`.
- `earlyExercisePremium` compares American and European values on an identical
  tree, so discretisation error cancels: it is zero for a call whose dividend
  yield does not exceed the risk-free rate, and positive for American puts.

## Exotic Options

Closed-form pricing for single barriers, digitals and average-price Asians. All
use continuous monitoring and the same input convention as Black-Scholes, with
cost of carry `b = r - q`.

### Barrier options

```ts
import { barrierOption } from 'meridianalgo';

const params = { S: 100, K: 100, T: 1, r: 0.05, sigma: 0.3, q: 0.02, H: 85 };

barrierOption(params, 'put', 'down', 'in');    // down-and-in put
barrierOption(params, 'put', 'down', 'out');   // down-and-out put
barrierOption({ ...params, rebate: 3 }, 'put', 'down', 'out');
```

The signature is `barrierOption(inputs, type, direction, kind)` where
`direction` is `'down'` or `'up'` and `kind` is `'in'` or `'out'` — all eight
Reiner-Rubinstein combinations. With no rebate, knock-in plus knock-out
reprices the vanilla option exactly (in-out parity). A barrier already breached
at inception settles immediately: a knock-in becomes the vanilla, a knock-out
pays the rebate.

### Digitals

```ts
import { cashOrNothing, assetOrNothing } from 'meridianalgo';

cashOrNothing(params, 'call', 10);   // pays 10 if it expires in the money
assetOrNothing(params, 'call');      // pays one unit of the underlying
```

A vanilla call replicates as `assetOrNothing - K * cashOrNothing`.

### Asian options

```ts
import { geometricAsian, arithmeticAsian } from 'meridianalgo';

geometricAsian(params, 'call');    // Kemna-Vorst, exact under geometric averaging
arithmeticAsian(params, 'call');   // Turnbull-Wakeman moment matching
```

Averaging damps the terminal distribution, so both trade below the vanilla, and
the arithmetic average dominates the geometric one. `geometricAsian` is also the
standard control variate for Monte-Carlo pricing of arithmetic Asians. The
Turnbull-Wakeman approximation loses accuracy when `sigma * sqrt(T)` is large —
use the [Monte Carlo engine](#monte-carlo-engine) in that regime.

## OptionChain

Manage a strikes × expiries grid.

```ts
import { OptionChain } from 'meridianalgo';

const chain = new OptionChain({ spot: 100, rate: 0.05 });
chain.addBulk([
  { strike: 95, expiry: 0.5, type: 'call', price: 8.20 },
  { strike: 100, expiry: 0.5, type: 'call', price: 5.10 },
  { strike: 105, expiry: 0.5, type: 'call', price: 2.80 },
]);
chain.computeImpliedVols().computeGreeks();
const slice = chain.slice({ expiry: 0.5, type: 'call' });
```

## Stochastic Models

### GBM

```ts
import { GBM } from 'meridianalgo';

const gbm = new GBM({ S0: 100, mu: 0.05, sigma: 0.2, T: 1, steps: 252 });
const paths = gbm.simulate({ paths: 10000, antithetic: true, seed: 42 });
const terminal = gbm.simulateTerminal({ paths: 100000, antithetic: true });
```

### Heston Stochastic Volatility

```ts
import { Heston } from 'meridianalgo';

const heston = new Heston({
  S0: 100, v0: 0.04, mu: 0.05,
  kappa: 2, theta: 0.04, xi: 0.3, rho: -0.7,
  T: 1, steps: 252,
});
const sims = heston.simulate({ paths: 10000, seed: 1 });
// Each sim has { prices: number[], variances: number[] }
```

### Merton Jump-Diffusion

```ts
import { MertonJump } from 'meridianalgo';

const merton = new MertonJump({
  S0: 100, mu: 0.05, sigma: 0.2,
  lambda: 1,         // 1 jump/year on average
  muJ: -0.1,         // jump log-mean
  sigmaJ: 0.15,      // jump log-stdev
  T: 1, steps: 252,
});
const paths = merton.simulate({ paths: 10000 });
```

### CIR Interest Rate

```ts
import { CIR } from 'meridianalgo';

const cir = new CIR({ r0: 0.03, kappa: 2, theta: 0.04, sigma: 0.1, T: 1, steps: 252 });
console.log(cir.fellerSatisfied());           // true
const paths = cir.simulate({ paths: 1000 });
const bondPrice = cir.bondPrice(0, 5, 0.03);  // closed-form zero-coupon bond
```

## Monte Carlo Engine

Variance reduction via antithetic sampling (in samplers) + control variates.

```ts
import { GBM, MonteCarloEngine } from 'meridianalgo';

const S0 = 100, K = 100, T = 1, r = 0.05, sigma = 0.2;
const gbm = new GBM({ S0, mu: r, sigma, T, steps: 1 });

const engine = new MonteCarloEngine(
  () => gbm.simulateTerminal({ paths: 100000, antithetic: true, seed: 42 }),
  (terminals) => terminals.map(s => Math.max(s - K, 0) * Math.exp(-r * T))
);

const { estimate, stderr, ci95, paths } = engine.run();
```

For control variates: pass `{ control: { values, expected } }` to `engine.run()`. The engine picks the optimal beta automatically.
