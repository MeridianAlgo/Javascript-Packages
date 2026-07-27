import {
  DiscountCurve,
  bootstrapSwapCurve,
  compoundedOvernightRate,
  fraRate,
  fraValue,
  parSwapRate,
  paymentSchedule,
  swapAnnuity,
  swapDv01,
  swapNpv,
} from '../src/rates';

const flatCurve = (rate: number, maxYears = 30): DiscountCurve =>
  DiscountCurve.fromZeroRates(
    Array.from({ length: maxYears * 2 }, (_, i) => ({ t: (i + 1) / 2, rate })),
  );

describe('DiscountCurve', () => {
  test('flat curve reprices its own zero rate at every tenor', () => {
    const curve = flatCurve(0.04);
    for (const t of [0.25, 1, 3.7, 10, 25]) {
      expect(curve.zeroRate(t)).toBeCloseTo(0.04, 10);
      expect(curve.discountFactor(t)).toBeCloseTo(Math.exp(-0.04 * t), 10);
    }
  });

  test('discount factor at t=0 is 1 and decreasing in t', () => {
    const curve = flatCurve(0.03);
    expect(curve.discountFactor(0)).toBe(1);
    expect(curve.discountFactor(5)).toBeLessThan(curve.discountFactor(1));
  });

  test('forward rate on a flat curve equals the zero rate', () => {
    const curve = flatCurve(0.05);
    expect(curve.forwardRate(2, 5)).toBeCloseTo(0.05, 10);
  });

  test('upward-sloping curve has forwards above spot rates', () => {
    const curve = DiscountCurve.fromZeroRates([
      { t: 1, rate: 0.02 },
      { t: 2, rate: 0.03 },
      { t: 5, rate: 0.04 },
    ]);
    expect(curve.forwardRate(1, 2)).toBeGreaterThan(curve.zeroRate(2));
  });

  test('shift moves every zero rate in parallel', () => {
    const curve = flatCurve(0.03).shift(0.01);
    expect(curve.zeroRate(4)).toBeCloseTo(0.04, 10);
  });

  test('rejects invalid input', () => {
    expect(() => new DiscountCurve([])).toThrow();
    expect(() => new DiscountCurve([{ t: -1, df: 0.9 }])).toThrow();
    expect(() => new DiscountCurve([{ t: 1, df: 0 }])).toThrow();
    expect(() => flatCurve(0.03).forwardRate(3, 1)).toThrow();
  });
});

describe('Swaps', () => {
  test('payment schedule covers every coupon date', () => {
    expect(paymentSchedule(2, 2)).toEqual([0.5, 1, 1.5, 2]);
    expect(paymentSchedule(3, 1)).toEqual([1, 2, 3]);
  });

  test('a swap struck at the par rate has zero value', () => {
    const curve = flatCurve(0.045);
    const par = parSwapRate(curve, 5);
    const npv = swapNpv(curve, { notional: 10_000_000, fixedRate: par, maturity: 5 });
    expect(Math.abs(npv)).toBeLessThan(1e-6);
  });

  test('payer and receiver values are mirror images', () => {
    const curve = flatCurve(0.04);
    const terms = { notional: 1_000_000, fixedRate: 0.03, maturity: 7 };
    expect(swapNpv(curve, terms, 'payer')).toBeCloseTo(-swapNpv(curve, terms, 'receiver'), 8);
  });

  test('payer swap gains when rates rise', () => {
    const curve = flatCurve(0.04);
    const terms = { notional: 1_000_000, fixedRate: 0.04, maturity: 10 };
    expect(swapNpv(curve.shift(0.005), terms, 'payer')).toBeGreaterThan(0);
    expect(swapNpv(curve.shift(-0.005), terms, 'payer')).toBeLessThan(0);
  });

  test('DV01 is close to notional * annuity * 1bp', () => {
    const curve = flatCurve(0.04);
    const terms = { notional: 1_000_000, fixedRate: 0.04, maturity: 10 };
    const expected = 1_000_000 * swapAnnuity(curve, 10) * 0.0001;
    // The annuity identity is a first-order approximation, so allow a few percent.
    expect(swapDv01(curve, terms) / expected).toBeCloseTo(1, 1);
  });

  test('bootstrapped curve reprices the input par rates', () => {
    const quotes = [
      { maturity: 1, rate: 0.030 },
      { maturity: 2, rate: 0.033 },
      { maturity: 3, rate: 0.035 },
      { maturity: 5, rate: 0.038 },
      { maturity: 10, rate: 0.041 },
    ];
    const curve = bootstrapSwapCurve(quotes);
    for (const q of quotes) {
      expect(parSwapRate(curve, q.maturity)).toBeCloseTo(q.rate, 8);
    }
  });
});

describe('FRAs', () => {
  test('a FRA struck at the forward rate is worth nothing', () => {
    const curve = flatCurve(0.035);
    const rate = fraRate(curve, 0.5, 1);
    const value = fraValue(curve, {
      notional: 5_000_000,
      start: 0.5,
      end: 1,
      contractRate: rate,
    });
    expect(Math.abs(value)).toBeLessThan(1e-6);
  });

  test('long FRA gains when the forward exceeds the contract rate', () => {
    const curve = flatCurve(0.05);
    const value = fraValue(curve, {
      notional: 1_000_000,
      start: 1,
      end: 1.5,
      contractRate: 0.01,
    });
    expect(value).toBeGreaterThan(0);
  });

  test('compounded overnight rate approximates the constant daily rate', () => {
    const rate = compoundedOvernightRate(new Array(90).fill(0.05), 360);
    expect(rate).toBeGreaterThan(0.05);
    expect(rate).toBeLessThan(0.0505);
  });
});
