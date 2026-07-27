/**
 * Interest Rates & FX Example
 *
 * Demonstrates the v3.15 additions:
 * - DiscountCurve: log-linear discount factors, zero and forward rates.
 * - Swaps: par rate, NPV, annuity, DV01, and bootstrapping a curve from quotes.
 * - FRAs: fair forward rate and mark-to-market value.
 * - FX: covered interest parity forwards, cross rates, carry, and
 *   Garman-Kohlhagen currency options.
 *
 * Run: npx ts-node examples/rates-and-fx.ts
 */

import {
  bootstrapSwapCurve,
  fraRate,
  fraValue,
  parSwapRate,
  swapAnnuity,
  swapDv01,
  swapNpv,
} from '../src/rates';
import {
  carryTradeReturn,
  crossRate,
  forwardPoints,
  fxForward,
  fxOptionGreeks,
  fxOptionPrice,
  impliedForeignRate,
} from '../src/fx';

// ---------------------------------------------------------------------------
// 1. Build a curve from par swap quotes
// ---------------------------------------------------------------------------
const quotes = [
  { maturity: 1, rate: 0.0425 },
  { maturity: 2, rate: 0.0410 },
  { maturity: 3, rate: 0.0398 },
  { maturity: 5, rate: 0.0392 },
  { maturity: 7, rate: 0.0395 },
  { maturity: 10, rate: 0.0402 },
];

const curve = bootstrapSwapCurve(quotes);

console.log('Bootstrapped curve');
for (const t of [1, 2, 5, 10]) {
  console.log(
    `  ${t}y  DF=${curve.discountFactor(t).toFixed(6)}` +
      `  zero=${(curve.zeroRate(t) * 100).toFixed(3)}%` +
      `  par=${(parSwapRate(curve, t) * 100).toFixed(3)}%`,
  );
}
console.log(`  1y1y forward: ${(curve.forwardRate(1, 2) * 100).toFixed(3)}%`);

// ---------------------------------------------------------------------------
// 2. Value a 5-year payer swap struck away from the market
// ---------------------------------------------------------------------------
const terms = { notional: 25_000_000, fixedRate: 0.035, maturity: 5, frequency: 2 };

console.log('\n5y payer swap on 25mm at 3.50% fixed');
console.log(`  par rate:   ${(parSwapRate(curve, 5) * 100).toFixed(3)}%`);
console.log(`  annuity:    ${swapAnnuity(curve, 5).toFixed(4)}`);
console.log(`  NPV:        ${swapNpv(curve, terms).toLocaleString('en-US', {
  maximumFractionDigits: 0,
})}`);
console.log(`  DV01:       ${swapDv01(curve, terms).toFixed(0)} per bp`);

// A 25bp parallel sell-off marks the payer position up.
console.log(
  `  NPV +25bp:  ${swapNpv(curve.shift(0.0025), terms).toLocaleString('en-US', {
    maximumFractionDigits: 0,
  })}`,
);

// ---------------------------------------------------------------------------
// 3. Forward rate agreement
// ---------------------------------------------------------------------------
const fair = fraRate(curve, 0.5, 1);
console.log('\n6x12 FRA on 10mm');
console.log(`  fair rate:  ${(fair * 100).toFixed(3)}%`);
console.log(
  `  value at 3.00% contract rate: ${fraValue(curve, {
    notional: 10_000_000,
    start: 0.5,
    end: 1,
    contractRate: 0.03,
  }).toFixed(0)}`,
);

// ---------------------------------------------------------------------------
// 4. FX forwards, cross rates and carry
// ---------------------------------------------------------------------------
const eurusd = { spot: 1.0850, domesticRate: 0.0425, foreignRate: 0.0235, T: 1 };

console.log('\nEUR/USD 1y forward');
console.log(`  forward:        ${fxForward(eurusd).toFixed(5)}`);
console.log(`  forward points: ${(forwardPoints(eurusd) * 10_000).toFixed(1)} pips`);
console.log(
  `  implied EUR rate from a 1.1000 quote: ${(
    impliedForeignRate(1.1, eurusd.spot, eurusd.domesticRate, 1) * 100
  ).toFixed(3)}%`,
);
console.log(`  EUR/GBP cross from 1.0850 and 1.2700: ${crossRate(1.085, 1.27).toFixed(5)}`);
console.log(
  `  carry (USD funded, EUR invested, spot -> 1.1000): ${(
    carryTradeReturn(1.085, 1.1, 0.0425, 0.0235, 1) * 100
  ).toFixed(2)}%`,
);

// ---------------------------------------------------------------------------
// 5. Garman-Kohlhagen currency option
// ---------------------------------------------------------------------------
const fxOption = { ...eurusd, strike: 1.1, sigma: 0.085 };
console.log('\n1y 1.1000 EUR call / USD put, 8.5% vol');
console.log(`  price:  ${fxOptionPrice(fxOption, 'call').toFixed(5)} USD per EUR`);
console.log(`  greeks: ${JSON.stringify(fxOptionGreeks(fxOption, 'call'), null, 0)}`);
