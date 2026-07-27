import {
  arithmeticAsian,
  assetOrNothing,
  barrierOption,
  binomialGreeks,
  binomialPrice,
  blackScholesGreeks,
  blackScholesPrice,
  cashOrNothing,
  earlyExercisePremium,
  geometricAsian,
} from '../src/options';

const vanilla = { S: 100, K: 100, T: 1, r: 0.05, sigma: 0.25, q: 0 };

describe('Binomial tree', () => {
  test('European price converges to Black-Scholes', () => {
    for (const type of ['call', 'put'] as const) {
      const tree = binomialPrice(vanilla, type, { steps: 2000 });
      expect(tree).toBeCloseTo(blackScholesPrice(vanilla, type), 2);
    }
  });

  test('American put is worth at least the European put', () => {
    const american = binomialPrice(vanilla, 'put', { steps: 500, exercise: 'american' });
    const european = binomialPrice(vanilla, 'put', { steps: 500 });
    expect(american).toBeGreaterThan(european);
    expect(earlyExercisePremium(vanilla, 'put', { steps: 500 })).toBeGreaterThan(0);
  });

  test('American call on a non-dividend payer matches the European call', () => {
    const american = binomialPrice(vanilla, 'call', { steps: 800, exercise: 'american' });
    expect(american).toBeCloseTo(blackScholesPrice(vanilla, 'call'), 2);
  });

  test('deep-in-the-money American put is at least its intrinsic value', () => {
    const deep = { ...vanilla, S: 50 };
    expect(binomialPrice(deep, 'put', { steps: 400, exercise: 'american' })).toBeGreaterThanOrEqual(
      50,
    );
  });

  test('tree Greeks agree with the closed form', () => {
    const tree = binomialGreeks(vanilla, 'call', { steps: 1000 });
    const closed = blackScholesGreeks(vanilla, 'call');
    expect(tree.delta).toBeCloseTo(closed.delta, 2);
    expect(tree.gamma).toBeCloseTo(closed.gamma, 3);
    expect(tree.vega).toBeCloseTo(closed.vega, 0);
    expect(tree.rho).toBeCloseTo(closed.rho, 0);
    expect(tree.theta).toBeLessThan(0);
  });

  test('expired options are worth intrinsic value', () => {
    expect(binomialPrice({ ...vanilla, T: 0, S: 120 }, 'call')).toBe(20);
    expect(binomialPrice({ ...vanilla, T: 0, S: 120 }, 'put')).toBe(0);
  });

  test('rejects degenerate inputs', () => {
    expect(() => binomialPrice({ ...vanilla, S: 0 }, 'call')).toThrow();
    expect(() => binomialPrice(vanilla, 'call', { steps: 2 })).toThrow();
  });
});

describe('Digital options', () => {
  test('cash-or-nothing call and put sum to the discounted cash', () => {
    const c = cashOrNothing(vanilla, 'call', 10);
    const p = cashOrNothing(vanilla, 'put', 10);
    expect(c + p).toBeCloseTo(10 * Math.exp(-vanilla.r * vanilla.T), 6);
  });

  test('asset-or-nothing call and put sum to the discounted spot', () => {
    const c = assetOrNothing(vanilla, 'call');
    const p = assetOrNothing(vanilla, 'put');
    expect(c + p).toBeCloseTo(vanilla.S * Math.exp(-vanilla.q * vanilla.T), 6);
  });

  test('asset-or-nothing minus strike * cash-or-nothing is the vanilla call', () => {
    const replicated = assetOrNothing(vanilla, 'call') - vanilla.K * cashOrNothing(vanilla, 'call');
    expect(replicated).toBeCloseTo(blackScholesPrice(vanilla, 'call'), 6);
  });

  test('expired digitals settle on moneyness', () => {
    expect(cashOrNothing({ ...vanilla, T: 0, S: 110 }, 'call', 5)).toBe(5);
    expect(cashOrNothing({ ...vanilla, T: 0, S: 90 }, 'call', 5)).toBe(0);
  });
});

describe('Barrier options', () => {
  const cases = [
    { direction: 'down', H: 90 },
    { direction: 'up', H: 120 },
  ] as const;

  test('in + out = vanilla for every type and direction', () => {
    for (const { direction, H } of cases) {
      for (const type of ['call', 'put'] as const) {
        for (const K of [80, 100, 130]) {
          const inputs = { ...vanilla, K, H };
          const knockIn = barrierOption(inputs, type, direction, 'in');
          const knockOut = barrierOption(inputs, type, direction, 'out');
          expect(knockIn + knockOut).toBeCloseTo(blackScholesPrice(inputs, type), 6);
        }
      }
    }
  });

  test('barrier options are never negative', () => {
    for (const { direction, H } of cases) {
      for (const type of ['call', 'put'] as const) {
        expect(barrierOption({ ...vanilla, H }, type, direction, 'in')).toBeGreaterThanOrEqual(0);
        expect(barrierOption({ ...vanilla, H }, type, direction, 'out')).toBeGreaterThanOrEqual(0);
      }
    }
  });

  test('a remote barrier leaves the knock-out close to vanilla', () => {
    const price = barrierOption({ ...vanilla, H: 10 }, 'call', 'down', 'out');
    expect(price).toBeCloseTo(blackScholesPrice(vanilla, 'call'), 3);
  });

  test('a breached knock-out pays only the rebate', () => {
    // Spot 100 is already at or above an up-barrier of 95.
    expect(barrierOption({ ...vanilla, H: 95, rebate: 2 }, 'call', 'up', 'out')).toBe(2);
    expect(barrierOption({ ...vanilla, H: 95 }, 'call', 'up', 'in')).toBeCloseTo(
      blackScholesPrice(vanilla, 'call'),
      10,
    );
  });

  test('rebate raises the value of a knock-out', () => {
    const withRebate = barrierOption({ ...vanilla, H: 90, rebate: 5 }, 'call', 'down', 'out');
    const without = barrierOption({ ...vanilla, H: 90 }, 'call', 'down', 'out');
    expect(withRebate).toBeGreaterThan(without);
  });

  test('rejects an invalid barrier', () => {
    expect(() => barrierOption({ ...vanilla, H: 0 }, 'call', 'down', 'out')).toThrow();
  });
});

describe('Asian options', () => {
  test('averaging makes an Asian cheaper than the vanilla', () => {
    expect(geometricAsian(vanilla, 'call')).toBeLessThan(blackScholesPrice(vanilla, 'call'));
    expect(arithmeticAsian(vanilla, 'call')).toBeLessThan(blackScholesPrice(vanilla, 'call'));
  });

  test('arithmetic average dominates the geometric average', () => {
    expect(arithmeticAsian(vanilla, 'call')).toBeGreaterThan(geometricAsian(vanilla, 'call'));
  });

  test('Asian put-call values respond to strike', () => {
    expect(geometricAsian({ ...vanilla, K: 80 }, 'call')).toBeGreaterThan(
      geometricAsian({ ...vanilla, K: 120 }, 'call'),
    );
    expect(arithmeticAsian({ ...vanilla, K: 120 }, 'put')).toBeGreaterThan(
      arithmeticAsian({ ...vanilla, K: 80 }, 'put'),
    );
  });

  test('zero time to expiry gives intrinsic value', () => {
    expect(geometricAsian({ ...vanilla, T: 0, S: 130 }, 'call')).toBe(30);
    expect(arithmeticAsian({ ...vanilla, T: 0, S: 70 }, 'put')).toBe(30);
  });
});
