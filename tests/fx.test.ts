import {
  carryTradeReturn,
  coveredInterestParityDeviation,
  crossRate,
  forwardPoints,
  fxForward,
  fxForwardValue,
  fxOptionGreeks,
  fxOptionPrice,
  impliedForeignRate,
} from '../src/fx';

const base = { spot: 1.1, domesticRate: 0.05, foreignRate: 0.03, T: 1 };

describe('FX forwards', () => {
  test('covered interest parity forward', () => {
    expect(fxForward(base)).toBeCloseTo(1.1 * Math.exp(0.02), 12);
  });

  test('forward trades at a premium when the domestic rate is higher', () => {
    expect(forwardPoints(base)).toBeGreaterThan(0);
    expect(forwardPoints({ ...base, domesticRate: 0.01 })).toBeLessThan(0);
  });

  test('a parity-consistent quote shows no arbitrage', () => {
    expect(coveredInterestParityDeviation(fxForward(base), base)).toBeCloseTo(0, 12);
  });

  test('implied foreign rate inverts the parity relation', () => {
    const f = fxForward(base);
    expect(impliedForeignRate(f, base.spot, base.domesticRate, base.T)).toBeCloseTo(0.03, 12);
  });

  test('cross rate divides two quotes against a common currency', () => {
    expect(crossRate(1.1, 1.25)).toBeCloseTo(0.88, 12);
    expect(() => crossRate(1.1, 0)).toThrow();
  });

  test('forward contract struck at the fair forward is worth zero', () => {
    expect(fxForwardValue(1_000_000, fxForward(base), base)).toBeCloseTo(0, 6);
  });

  test('rejects non-positive spot', () => {
    expect(() => fxForward({ ...base, spot: 0 })).toThrow();
  });
});

describe('Carry trade', () => {
  test('unchanged spot leaves the interest differential as a loss for the low-yielder', () => {
    // Borrowing at 5% to invest at 3% loses the differential when spot is flat.
    expect(carryTradeReturn(1.1, 1.1, 0.05, 0.03, 1)).toBeLessThan(0);
  });

  test('foreign appreciation adds to the carry', () => {
    const flat = carryTradeReturn(1.1, 1.1, 0.03, 0.05, 1);
    const up = carryTradeReturn(1.1, 1.15, 0.03, 0.05, 1);
    expect(up).toBeGreaterThan(flat);
    expect(flat).toBeGreaterThan(0);
  });
});

describe('Garman-Kohlhagen options', () => {
  const opt = { ...base, strike: 1.1, sigma: 0.12 };

  test('put-call parity holds', () => {
    const c = fxOptionPrice(opt, 'call');
    const p = fxOptionPrice(opt, 'put');
    const expected =
      opt.spot * Math.exp(-opt.foreignRate * opt.T) -
      opt.strike * Math.exp(-opt.domesticRate * opt.T);
    expect(c - p).toBeCloseTo(expected, 8);
  });

  test('call delta is positive and below the discounted foreign factor', () => {
    const { delta } = fxOptionGreeks(opt, 'call');
    expect(delta).toBeGreaterThan(0);
    expect(delta).toBeLessThan(Math.exp(-opt.foreignRate * opt.T));
  });

  test('price increases with volatility', () => {
    expect(fxOptionPrice({ ...opt, sigma: 0.2 }, 'call')).toBeGreaterThan(
      fxOptionPrice(opt, 'call'),
    );
  });
});
