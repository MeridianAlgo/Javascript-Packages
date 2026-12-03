/**
 * Performance report from a CSV file, with no network access.
 *
 * Writes a synthetic price history to a temporary CSV, reads it back with
 * readBarsCsv, runs a moving-average strategy over it and prints a tear sheet
 * against buy-and-hold, plus a few rolling metrics.
 *
 *   npm run example:report
 */

import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import {
  Bar,
  writeBarsCsv,
  readBarsCsv,
  normalRng,
  Indicators,
  performanceReport,
  formatPerformanceReport,
  returnsFromEquity,
  rollingSharpe,
  rollingBeta,
} from '../src';

// 1. Two years of weekday prices from a seeded random walk.
const z = normalRng(2024);
const bars: Bar[] = [];
let price = 100;
const day = new Date(Date.UTC(2023, 0, 2));
while (bars.length < 504) {
  const dow = day.getUTCDay();
  if (dow !== 0 && dow !== 6) {
    const open = price;
    price *= 1 + 0.0003 + 0.012 * z();
    bars.push({
      t: new Date(day),
      o: open,
      h: Math.max(open, price) * 1.004,
      l: Math.min(open, price) * 0.996,
      c: price,
      v: 1_000_000,
      symbol: 'DEMO',
    });
  }
  day.setUTCDate(day.getUTCDate() + 1);
}

const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'meridianalgo-')), 'DEMO.csv');
writeBarsCsv(file, bars, { timeFormat: 'date' });
const loaded = readBarsCsv(file);
console.log(`Read ${loaded.length} bars from ${file}\n`);

// 2. A 20/50 moving-average crossover, long or flat, trading on the next bar.
const closes = loaded.map((b) => b.c);
const fast = Indicators.sma(closes, 20);
const slow = Indicators.sma(closes, 50);
const assetReturns = returnsFromEquity(closes);
const strategyReturns = assetReturns.map((r, i) => (fast[i] > slow[i] ? r : 0));
const dates = loaded.slice(1).map((b) => b.t);

// 3. Tear sheet against buy-and-hold.
const report = performanceReport({
  returns: strategyReturns,
  dates,
  benchmarkReturns: assetReturns,
  riskFreeRate: 0.03,
});
console.log(formatPerformanceReport(report));

// 4. Rolling 63-day metrics, sampled at quarter ends.
const sharpe = rollingSharpe(strategyReturns, 63, 0.03);
const beta = rollingBeta(strategyReturns, assetReturns, 63);
console.log('\nRolling 63-day metrics');
for (let i = 62; i < dates.length; i += 63) {
  console.log(`  ${dates[i].toISOString().slice(0, 10)}  Sharpe ${sharpe[i].toFixed(2).padStart(6)}  beta ${beta[i].toFixed(2)}`);
}
