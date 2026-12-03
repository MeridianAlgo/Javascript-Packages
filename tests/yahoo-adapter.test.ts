import { describe, it, expect, jest } from '@jest/globals';

const chart = jest.fn<(...args: unknown[]) => Promise<unknown>>();
jest.mock('yahoo-finance2', () => ({ __esModule: true, default: { chart } }));

import { YahooAdapter } from '../src/data/yahoo';

describe('YahooAdapter', () => {
  it('maps chart quotes to bars and drops rows without a close', async () => {
    chart.mockResolvedValueOnce({
      quotes: [
        { date: new Date('2024-01-02'), open: 1, high: 2, low: 0.5, close: 1.5, volume: 100 },
        { date: new Date('2024-01-03'), open: null, high: null, low: null, close: null, volume: null },
        { date: new Date('2024-01-04'), open: null, high: 3, low: null, close: 2.5, volume: null },
      ],
    });
    const bars = await new YahooAdapter().ohlcv('AAPL', { start: '2024-01-01', end: '2024-01-05', interval: '1w' });
    expect(bars).toEqual([
      { t: new Date('2024-01-02'), o: 1, h: 2, l: 0.5, c: 1.5, v: 100, symbol: 'AAPL' },
      { t: new Date('2024-01-04'), o: 2.5, h: 3, l: 2.5, c: 2.5, v: 0, symbol: 'AAPL' },
    ]);
    expect(chart).toHaveBeenCalledWith('AAPL', expect.objectContaining({ interval: '1wk' }));
  });

  it('returns an empty list when Yahoo has no quotes', async () => {
    chart.mockResolvedValueOnce({});
    await expect(new YahooAdapter().ohlcv('X', { start: '2024-01-01', end: '2024-01-02', interval: '1d' })).resolves.toEqual([]);
  });

  it('wraps fetch errors and keeps the original as cause', async () => {
    const original = new Error('429');
    chart.mockRejectedValueOnce(original);
    jest.spyOn(console, 'error').mockImplementation(() => undefined);
    const err = await new YahooAdapter()
      .ohlcv('X', { start: '2024-01-01', end: '2024-01-02', interval: '1d' })
      .catch((e: Error) => e);
    expect((err as Error).message).toContain('Failed to fetch data from Yahoo Finance');
    expect((err as Error & { cause?: unknown }).cause).toBe(original);
  });
});
