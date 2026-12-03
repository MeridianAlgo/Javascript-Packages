/**
 * Stress testing
 */

import { Position } from '../core';

/**
 * Current value of a position: its `marketValue` when set, otherwise
 * quantity times average price.
 */
function positionValue(position: Position): number {
  if (typeof position.marketValue === 'number' && Number.isFinite(position.marketValue) && position.marketValue !== 0) {
    return position.marketValue;
  }
  return position.qty * position.avgPrice;
}

export class StressTesting {
  /**
   * Scenario analysis: apply a return shock per symbol to each position's
   * current value. Symbols missing from `shocks` are left unchanged.
   */
  static scenario(
    portfolio: Position[],
    shocks: Record<string, number>
  ): { pnl: number; newValue: number; breakdown: Record<string, number> } {
    let totalPnl = 0;
    let newValue = 0;
    const breakdown: Record<string, number> = {};
    
    for (const position of portfolio) {
      const shock = shocks[position.symbol] || 0;
      const value = positionValue(position);
      const positionPnl = value * shock;

      totalPnl += positionPnl;
      newValue += value + positionPnl;
      breakdown[position.symbol] = (breakdown[position.symbol] || 0) + positionPnl;
    }
    
    return { pnl: totalPnl, newValue, breakdown };
  }
  
  /**
   * Historical stress test
   */
  static historical(
    portfolio: Position[],
    historicalEvent: { date: Date; returns: Record<string, number> }
  ): { pnl: number; breakdown: Record<string, number> } {
    return this.scenario(portfolio, historicalEvent.returns);
  }
  
  /**
   * Monte Carlo stress test with correlated normal returns.
   *
   * `correlations` is ordered like `portfolio`. `var95` is the 5th percentile
   * P&L (a negative number for a loss) and `cvar95` the mean of all scenarios
   * at or below it. Pass a seeded `rng` (uniform [0, 1)) for reproducible runs.
   */
  static monteCarlo(
    portfolio: Position[],
    meanReturns: Record<string, number>,
    volatilities: Record<string, number>,
    correlations: number[][],
    simulations: number,
    horizon: number,
    rng: () => number = Math.random
  ): {
    scenarios: number[];
    var95: number;
    cvar95: number;
    worstCase: number;
    bestCase: number;
  } {
    if (!(simulations >= 1)) throw new Error('simulations must be at least 1');
    const symbols = portfolio.map(p => p.symbol);
    if (correlations.length !== symbols.length) {
      throw new Error('correlations must be an n x n matrix ordered like portfolio');
    }
    const L = this.choleskyDecomposition(correlations);
    const scenarios: number[] = [];

    for (let sim = 0; sim < simulations; sim++) {
      const randomReturns = this.generateCorrelatedReturns(
        symbols,
        meanReturns,
        volatilities,
        L,
        horizon,
        rng
      );

      let pnl = 0;
      for (let i = 0; i < portfolio.length; i++) {
        pnl += positionValue(portfolio[i]) * randomReturns[i];
      }

      scenarios.push(pnl);
    }

    scenarios.sort((a, b) => a - b);

    const var95Index = Math.floor(simulations * 0.05);
    const var95 = scenarios[var95Index];

    const tailScenarios = scenarios.slice(0, var95Index + 1);
    const cvar95 = tailScenarios.reduce((a, b) => a + b, 0) / tailScenarios.length;
    
    return {
      scenarios,
      var95,
      cvar95,
      worstCase: scenarios[0],
      bestCase: scenarios[scenarios.length - 1]
    };
  }
  
  /**
   * Generate correlated random returns
   */
  private static generateCorrelatedReturns(
    symbols: string[],
    meanReturns: Record<string, number>,
    volatilities: Record<string, number>,
    L: number[][],
    horizon: number,
    rng: () => number
  ): number[] {
    const n = symbols.length;

    const z: number[] = [];
    for (let i = 0; i < n; i++) {
      z.push(this.randomNormal(rng));
    }

    // Transform to correlated variables
    const correlatedZ: number[] = [];
    for (let i = 0; i < n; i++) {
      let sum = 0;
      for (let j = 0; j <= i; j++) {
        sum += L[i][j] * z[j];
      }
      correlatedZ.push(sum);
    }
    
    const returns: number[] = new Array(n);
    for (let i = 0; i < n; i++) {
      const symbol = symbols[i];
      const mean = meanReturns[symbol] || 0;
      const vol = volatilities[symbol] || 0;

      returns[i] = mean * horizon + vol * Math.sqrt(horizon) * correlatedZ[i];
    }

    return returns;
  }
  
  /**
   * Cholesky decomposition (simplified)
   */
  private static choleskyDecomposition(matrix: number[][]): number[][] {
    const n = matrix.length;
    const L: number[][] = Array(n).fill(0).map(() => Array(n).fill(0));
    
    for (let i = 0; i < n; i++) {
      for (let j = 0; j <= i; j++) {
        let sum = 0;
        
        if (j === i) {
          for (let k = 0; k < j; k++) {
            sum += L[j][k] * L[j][k];
          }
          L[j][j] = Math.sqrt(Math.max(matrix[j][j] - sum, 0));
        } else {
          for (let k = 0; k < j; k++) {
            sum += L[i][k] * L[j][k];
          }
          L[i][j] = L[j][j] > 0 ? (matrix[i][j] - sum) / L[j][j] : 0;
        }
      }
    }
    
    return L;
  }
  
  /**
   * Random normal variable
   */
  private static randomNormal(rng: () => number): number {
    const u1 = Math.max(rng(), 1e-12);
    const u2 = rng();
    return Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
  }
}

