import { describe, it, expect } from '@jest/globals';
import { standardNormalCdf } from '../src/utils/normal';
import { normalCdf } from '../src/options/black-scholes';
import { StatUtils } from '../src/utils/stats';

// Reference values from high-precision evaluation of 0.5 * erfc(-x / sqrt(2)).
const REFERENCE: [number, number][] = [
  [-10, 7.619853024160527e-24],
  [-8, 6.22096057427178e-16],
  [-5, 2.866515718791939e-7],
  [-1, 0.15865525393145707],
  [-0.5, 0.3085375387259869],
  [0, 0.5],
  [1.96, 0.9750021048517795],
  [3, 0.9986501019683699],
];

describe('standardNormalCdf', () => {
  it.each(REFERENCE)('N(%d) to near double precision', (x, expected) => {
    const got = standardNormalCdf(x);
    expect(Math.abs(got - expected) / expected).toBeLessThan(1e-8);
  });

  it('is symmetric and handles extremes', () => {
    for (const x of [0.1, 0.7, 2.3, 6.5, 7.5, 12]) {
      expect(standardNormalCdf(x) + standardNormalCdf(-x)).toBeCloseTo(1, 14);
    }
    expect(standardNormalCdf(40)).toBe(1);
    expect(standardNormalCdf(-40)).toBe(0);
    expect(standardNormalCdf(Infinity)).toBe(1);
    expect(standardNormalCdf(-Infinity)).toBe(0);
    expect(Number.isNaN(standardNormalCdf(NaN))).toBe(true);
  });

  it('is the implementation behind StatUtils and the options module', () => {
    for (const [x] of REFERENCE) {
      expect(StatUtils.normalCDF(x)).toBe(standardNormalCdf(x));
      expect(normalCdf(x)).toBe(standardNormalCdf(x));
    }
  });
});
