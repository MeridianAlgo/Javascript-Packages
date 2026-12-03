/**
 * Yahoo Finance data adapter
 */

import type YahooFinance from 'yahoo-finance2';
import { Bar } from '../core';
import { DataAdapter } from './types';

type YahooClient = typeof YahooFinance;
let client: YahooClient | undefined;

/**
 * Load yahoo-finance2 on first use. Requiring it prints a console notice, and
 * the package root re-exports this adapter, so a top-level import would print
 * that notice for every user of the library, including those who never fetch
 * from Yahoo.
 */
function yahooClient(): YahooClient {
  if (!client) {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const mod = require('yahoo-finance2');
    client = (mod && mod.__esModule ? mod.default : mod.default ?? mod) as YahooClient;
  }
  return client;
}

export class YahooAdapter implements DataAdapter {
  id = 'yahoo';
  
  async ohlcv(
    symbol: string,
    options: {
      start: Date | string;
      end: Date | string;
      interval: '1m' | '5m' | '15m' | '1h' | '4h' | '1d' | '1w';
    }
  ): Promise<Bar[]> {
    try {
      const start = typeof options.start === 'string' ? new Date(options.start) : options.start;
      const end = typeof options.end === 'string' ? new Date(options.end) : options.end;
      
      // Map our intervals to Yahoo Finance intervals
      const intervalMap: Record<string, string> = {
        '1m': '1m',
        '5m': '5m',
        '15m': '15m',
        '1h': '1h',
        '4h': '1h', // Yahoo doesn't have 4h, use 1h
        '1d': '1d',
        '1w': '1wk'
      };
      
      const result = await yahooClient().chart(symbol, {
        period1: start,
        period2: end,
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        interval: intervalMap[options.interval] as any
      });
      
      if (!result || !result.quotes) {
        return [];
      }
      
      // Yahoo returns rows with null prices for halted or partial sessions;
      // drop them rather than turning them into zero-priced bars.
      const bars: Bar[] = result.quotes
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        .filter((quote: any) => quote.close !== null && quote.close !== undefined)
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        .map((quote: any) => ({
          t: quote.date,
          o: quote.open ?? quote.close,
          h: quote.high ?? quote.close,
          l: quote.low ?? quote.close,
          c: quote.close,
          v: quote.volume ?? 0,
          symbol
        }));
      
      return bars;
    } catch (error) {
      // eslint-disable-next-line no-console
      console.error(`Error fetching data for ${symbol}:`, error);
      throw new Error(`Failed to fetch data from Yahoo Finance: ${error}`, { cause: error });
    }
  }
}

