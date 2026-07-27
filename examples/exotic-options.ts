/**
 * American & Exotic Options Example
 *
 * Demonstrates the v3.15 additions:
 * - Cox-Ross-Rubinstein binomial trees for European and American exercise,
 *   with tree Greeks and the early-exercise premium.
 * - Single barrier options (Reiner-Rubinstein) and in-out parity.
 * - Cash-or-nothing and asset-or-nothing digitals.
 * - Geometric (Kemna-Vorst) and arithmetic (Turnbull-Wakeman) Asians.
 *
 * Run: npx ts-node examples/exotic-options.ts
 */

import {
  arithmeticAsian,
  assetOrNothing,
  barrierOption,
  binomialGreeks,
  binomialPrice,
  blackScholesPrice,
  cashOrNothing,
  earlyExercisePremium,
  geometricAsian,
} from '../src/options';

const option = { S: 100, K: 100, T: 1, r: 0.05, sigma: 0.3, q: 0.02 };
const fmt = (x: number): string => x.toFixed(4);

// ---------------------------------------------------------------------------
// 1. American vs European exercise
// ---------------------------------------------------------------------------
console.log('European put');
console.log(`  Black-Scholes: ${fmt(blackScholesPrice(option, 'put'))}`);
console.log(`  Binomial:      ${fmt(binomialPrice(option, 'put', { steps: 1000 }))}`);

console.log('American put');
console.log(
  `  Binomial:      ${fmt(binomialPrice(option, 'put', { steps: 1000, exercise: 'american' }))}`,
);
console.log(`  Early-exercise premium: ${fmt(earlyExercisePremium(option, 'put', { steps: 1000 }))}`);

console.log('American call on a dividend payer');
console.log(
  `  Premium over European: ${fmt(earlyExercisePremium(option, 'call', { steps: 1000 }))}`,
);
console.log(`  Tree Greeks: ${JSON.stringify(binomialGreeks(option, 'call', { steps: 1000 }))}`);

// ---------------------------------------------------------------------------
// 2. Barrier options
// ---------------------------------------------------------------------------
const barrier = { ...option, H: 85 };
const knockIn = barrierOption(barrier, 'put', 'down', 'in');
const knockOut = barrierOption(barrier, 'put', 'down', 'out');

console.log('\n1y put, down barrier at 85');
console.log(`  down-and-in:   ${fmt(knockIn)}`);
console.log(`  down-and-out:  ${fmt(knockOut)}`);
console.log(`  in + out:      ${fmt(knockIn + knockOut)}`);
console.log(`  vanilla put:   ${fmt(blackScholesPrice(option, 'put'))}`);
console.log(
  `  down-and-out with a 3.00 rebate: ${fmt(
    barrierOption({ ...barrier, rebate: 3 }, 'put', 'down', 'out'),
  )}`,
);

// ---------------------------------------------------------------------------
// 3. Digitals
// ---------------------------------------------------------------------------
console.log('\nDigitals struck at 100');
console.log(`  cash-or-nothing call (10 payout): ${fmt(cashOrNothing(option, 'call', 10))}`);
console.log(`  cash-or-nothing put  (10 payout): ${fmt(cashOrNothing(option, 'put', 10))}`);
console.log(`  asset-or-nothing call:            ${fmt(assetOrNothing(option, 'call'))}`);
// A vanilla call replicates as asset-or-nothing minus K cash-or-nothing units.
console.log(
  `  replicated vanilla call:          ${fmt(
    assetOrNothing(option, 'call') - option.K * cashOrNothing(option, 'call'),
  )}`,
);

// ---------------------------------------------------------------------------
// 4. Asian options
// ---------------------------------------------------------------------------
console.log('\nAverage-price Asians, 1y averaging');
console.log(`  vanilla call:     ${fmt(blackScholesPrice(option, 'call'))}`);
console.log(`  arithmetic Asian: ${fmt(arithmeticAsian(option, 'call'))}`);
console.log(`  geometric Asian:  ${fmt(geometricAsian(option, 'call'))}`);
console.log('  Averaging damps the terminal distribution, so both trade below the vanilla.');
