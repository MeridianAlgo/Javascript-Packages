# Foreign Exchange

Covered interest parity, cross rates, carry and currency options.

**Quote convention.** Every rate is the amount of *domestic* currency per one
unit of *foreign* currency. For EUR/USD at 1.0850 the domestic currency is USD
and the foreign currency is EUR. Interest rates are continuously compounded
decimals; times are in years.

## Forwards and covered interest parity

```ts
import { fxForward, forwardPoints, coveredInterestParityDeviation } from 'meridianalgo';

const eurusd = {
  spot: 1.0850,
  domesticRate: 0.0425,   // USD
  foreignRate: 0.0235,    // EUR
  T: 1,
};

fxForward(eurusd);         // 1.10581 = S * exp((rd - rf) * T)
forwardPoints(eurusd);     // forward - spot, positive when rd > rf

// Arbitrage check against a broker quote
coveredInterestParityDeviation(1.1000, eurusd);   // profit per unit of EUR, before costs
```

## Implied foreign rate (cross-currency basis)

Solving parity for the foreign rate turns a forward quote into a funding rate.
The gap versus the observed money-market rate is the cross-currency basis.

```ts
import { impliedForeignRate } from 'meridianalgo';

impliedForeignRate(1.1000, 1.0850, 0.0425, 1);   // 0.02877
```

## Cross rates

```ts
import { crossRate } from 'meridianalgo';

// EUR/USD = 1.0850 and GBP/USD = 1.2700 → EUR/GBP
crossRate(1.0850, 1.2700);   // 0.85433
```

Both inputs are quoted against the same common currency.

## Carry trades

Total return of an unhedged carry position: borrow domestic, invest foreign,
unwind at `spotEnd`. The result is a decimal return on the domestic notional.

```ts
import { carryTradeReturn } from 'meridianalgo';

carryTradeReturn(1.0850, 1.1000, 0.0425, 0.0235, 1);   // -0.0055
```

Positive when the appreciation of the foreign currency plus its interest
outweighs the domestic funding cost.

## Forward contract mark-to-market

```ts
import { fxForwardValue } from 'meridianalgo';

// 10mm EUR bought forward at 1.0900, valued today
fxForwardValue(10_000_000, 1.0900, eurusd);
```

## Garman-Kohlhagen currency options

Black-Scholes with the foreign interest rate in place of the dividend yield. A
call is the right to buy one unit of foreign currency for `strike` units of
domestic currency.

```ts
import { fxOptionPrice, fxOptionGreeks } from 'meridianalgo';

const option = { ...eurusd, strike: 1.1000, sigma: 0.085 };

fxOptionPrice(option, 'call');    // 0.03869 USD per EUR of notional
fxOptionGreeks(option, 'call');   // { delta, gamma, theta, vega, rho }
```

Put-call parity holds exactly:

```
C - P = S * exp(-rf * T) - K * exp(-rd * T)
```

Multiply the price by the foreign notional to get the domestic-currency premium.

## Conventions and limitations

- European exercise, flat volatility. For a volatility smile, price each strike
  with its own `sigma`, or use [implied volatility](./OPTIONS.md) to back it out
  of market premiums.
- Delta here is the standard spot delta in domestic units; premium-adjusted and
  forward deltas are not provided.
- Continuous compounding throughout — convert money-market quotes before use.
