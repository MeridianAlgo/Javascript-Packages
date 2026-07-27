# Interest Rates: Curves, Swaps & FRAs

Linear interest-rate products valued off a single discount curve. Rates are
continuously compounded decimals and times are in years unless a function says
otherwise.

Related: [Fixed Income](./FINANCE.md) for bonds, [Yield Curves](./CURVES.md) for
Nelson-Siegel fitting, [Credit](./CREDIT.md) for hazard rates and Z-spreads.

## DiscountCurve

A term structure of discount factors. Interpolation is log-linear in the
discount factor — equivalent to piecewise-constant instantaneous forward rates,
the market convention for a curve built from deposits and swaps. Outside the
node range the nearest zero rate is held flat.

```ts
import { DiscountCurve } from 'meridianalgo';

const curve = DiscountCurve.fromZeroRates([
  { t: 1, rate: 0.0420 },
  { t: 2, rate: 0.0405 },
  { t: 5, rate: 0.0387 },
  { t: 10, rate: 0.0399 },
]);

curve.discountFactor(3.5);          // interpolated DF
curve.zeroRate(3.5);                // continuously compounded zero rate
curve.forwardRate(1, 2);            // 1y1y continuously compounded forward
curve.simpleForwardRate(0.5, 1);    // money-market (simple) forward
curve.presentValue([{ t: 2, amount: 1_000_000 }]);
curve.shift(0.0001);                // parallel +1bp copy, for risk
curve.nodes;                        // the sorted input points
curve.maxTime;                      // longest node
```

Construct directly from discount factors when you already have them:

```ts
new DiscountCurve([{ t: 1, df: 0.9589 }, { t: 2, df: 0.9221 }]);
```

Discount factors must be positive and node times strictly positive; the
constructor throws otherwise.

## Bootstrapping from par swap quotes

`bootstrapSwapCurve` solves discount factors forward one coupon period at a
time. Quoted par rates are linearly interpolated onto the payment grid, so any
set of maturities may be supplied.

```ts
import { bootstrapSwapCurve, parSwapRate } from 'meridianalgo';

const curve = bootstrapSwapCurve(
  [
    { maturity: 1, rate: 0.0425 },
    { maturity: 2, rate: 0.0410 },
    { maturity: 5, rate: 0.0392 },
    { maturity: 10, rate: 0.0402 },
  ],
  2, // fixed-leg payments per year (default 2)
);

parSwapRate(curve, 5);   // 0.0392 — the curve reprices its own inputs
```

## Swap pricing

Single-curve convention: the same curve discounts cashflows and projects
forwards. Accrual factors are uniform (`1 / frequency`), which gives the
standard identity `parRate = (1 - DF(T)) / annuity`.

```ts
import { paymentSchedule, swapAnnuity, parSwapRate, swapNpv, swapDv01 } from 'meridianalgo';

paymentSchedule(2, 2);          // [0.5, 1, 1.5, 2]
swapAnnuity(curve, 5);          // PV of 1 unit of fixed rate
parSwapRate(curve, 5);          // fair fixed rate

const terms = {
  notional: 25_000_000,
  fixedRate: 0.035,
  maturity: 5,
  frequency: 2,      // optional, default 2
};

swapNpv(curve, terms, 'payer');      // pays fixed, receives floating
swapNpv(curve, terms, 'receiver');   // exact mirror image
swapDv01(curve, terms, 'payer');     // value change per 1bp, central difference
```

A payer swap gains when rates rise: `swapNpv(curve.shift(0.0025), terms)` prices
the same position after a 25bp parallel sell-off.

## Forward rate agreements

```ts
import { fraRate, fraValue } from 'meridianalgo';

fraRate(curve, 0.5, 1);   // fair simple forward for the 6x12 period

fraValue(curve, {
  notional: 10_000_000,
  start: 0.5,
  end: 1,
  contractRate: 0.03,
});
```

`fraValue` returns the value of the long side (pays fixed, receives floating),
settled at the end of the accrual period. A FRA struck at `fraRate` is worth
zero.

## Compounded overnight rates

Turns a series of daily simple rates into the equivalent single simple rate over
the period — the calculation behind SOFR/ESTR-style compounded settings.

```ts
import { compoundedOvernightRate } from 'meridianalgo';

compoundedOvernightRate(dailyFixings, 360);   // day-count basis, default 360
```

## Conventions and limitations

- Uniform accrual factors; day-count conventions (30/360, ACT/365, …) are not
  modelled. For exact accruals, price the legs with `DiscountCurve.presentValue`
  against your own schedule.
- Single-curve discounting: no OIS/LIBOR basis, no collateral (CSA) discounting.
- The first fixing of a swap's floating leg is assumed to reset today.
