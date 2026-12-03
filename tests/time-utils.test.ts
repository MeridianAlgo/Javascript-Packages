import { describe, it, expect } from '@jest/globals';
import { TimeUtils } from '../src/utils/time';
import { Bar } from '../src/core';

const iso = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

describe('TimeUtils.easterSunday', () => {
  it.each([
    [2000, '2000-04-23'],
    [2019, '2019-04-21'],
    [2024, '2024-03-31'],
    [2025, '2025-04-20'],
    [2026, '2026-04-05'],
    [2038, '2038-04-25'],
  ])('%i -> %s', (year, expected) => {
    expect(iso(TimeUtils.easterSunday(year))).toBe(expected);
  });
});

describe('TimeUtils.holidays', () => {
  it('matches the published NYSE 2025 calendar (excluding the one-off Jan 9 closure)', () => {
    expect(TimeUtils.holidays(2025).map((h) => iso(h.date))).toEqual([
      '2025-01-01',
      '2025-01-20',
      '2025-02-17',
      '2025-04-18',
      '2025-05-26',
      '2025-06-19',
      '2025-07-04',
      '2025-09-01',
      '2025-11-27',
      '2025-12-25',
    ]);
  });

  it('matches the published NYSE 2026 calendar, including observed July 4', () => {
    expect(TimeUtils.holidays(2026).map((h) => iso(h.date))).toEqual([
      '2026-01-01',
      '2026-01-19',
      '2026-02-16',
      '2026-04-03',
      '2026-05-25',
      '2026-06-19',
      '2026-07-03',
      '2026-09-07',
      '2026-11-26',
      '2026-12-25',
    ]);
  });

  it('does not observe a Saturday New Year on the prior Friday', () => {
    expect(TimeUtils.isHoliday(new Date(2021, 11, 31))).toBe(false);
    expect(TimeUtils.holidays(2022).some((h) => h.name === "New Year's Day")).toBe(false);
  });

  it('moves Sunday holidays to Monday', () => {
    expect(TimeUtils.holidayName(new Date(2022, 11, 26))).toBe('Christmas Day');
    expect(TimeUtils.holidayName(new Date(2021, 6, 5))).toBe('Independence Day');
  });

  it('only includes Juneteenth from 2022', () => {
    expect(TimeUtils.holidays(2021).some((h) => h.name === 'Juneteenth')).toBe(false);
    expect(TimeUtils.holidayName(new Date(2027, 5, 18))).toBe('Juneteenth');
  });

  it('returns copies so callers cannot corrupt the cache', () => {
    const first = TimeUtils.holidays(2030);
    first[0].date.setFullYear(1999);
    expect(TimeUtils.holidays(2030)[0].date.getFullYear()).toBe(2030);
  });
});

describe('TimeUtils trading-day logic', () => {
  it('counts 251 trading days in 2025', () => {
    expect(TimeUtils.tradingDays(new Date(2025, 0, 1), new Date(2025, 11, 31))).toBe(251);
  });

  it('flags weekends and holidays as non-trading days', () => {
    expect(TimeUtils.isTradingDay(new Date(2025, 3, 18))).toBe(false); // Good Friday
    expect(TimeUtils.isTradingDay(new Date(2025, 3, 19))).toBe(false); // Saturday
    expect(TimeUtils.isTradingDay(new Date(2025, 3, 21))).toBe(true);
  });

  it('adds and subtracts trading days across a holiday weekend', () => {
    const thursday = new Date(2025, 3, 17);
    expect(iso(TimeUtils.addTradingDays(thursday, 1))).toBe('2025-04-21');
    expect(iso(TimeUtils.addTradingDays(new Date(2025, 3, 21), -1))).toBe('2025-04-17');
    expect(iso(TimeUtils.addTradingDays(thursday, 0))).toBe('2025-04-17');
  });

  it('adds calendar days and clamps to day boundaries', () => {
    const d = new Date(2025, 0, 31, 15, 45);
    expect(iso(TimeUtils.addDays(d, 1))).toBe('2025-02-01');
    expect(TimeUtils.startOfDay(d).getHours()).toBe(0);
    const end = TimeUtils.endOfDay(d);
    expect([end.getHours(), end.getMinutes(), end.getSeconds(), end.getMilliseconds()]).toEqual([23, 59, 59, 999]);
  });

  it('formats and parses ISO dates', () => {
    expect(TimeUtils.formatDate(new Date(Date.UTC(2024, 1, 29, 12)))).toBe('2024-02-29');
    expect(TimeUtils.parseDate('2024-02-29T00:00:00Z').getTime()).toBe(Date.UTC(2024, 1, 29));
  });
});

describe('TimeUtils session hours', () => {
  it('knows the scheduled early closes', () => {
    expect(TimeUtils.isEarlyClose(new Date(2025, 6, 3))).toBe(true);
    expect(TimeUtils.isEarlyClose(new Date(2025, 10, 28))).toBe(true);
    expect(TimeUtils.isEarlyClose(new Date(2025, 11, 24))).toBe(true);
    // July 3, 2026 is the observed Independence Day, so not an early close.
    expect(TimeUtils.isEarlyClose(new Date(2026, 6, 3))).toBe(false);
    expect(TimeUtils.isEarlyClose(new Date(2025, 6, 2))).toBe(false);
  });

  it('reports the close time for regular, early and closed days', () => {
    expect(TimeUtils.closeMinutes(new Date(2025, 6, 2))).toBe(960);
    expect(TimeUtils.closeMinutes(new Date(2025, 10, 28))).toBe(780);
    expect(TimeUtils.closeMinutes(new Date(2025, 10, 27))).toBeNull();
  });

  it('checks whether the session is open', () => {
    expect(TimeUtils.isMarketOpen(new Date(2025, 6, 2, 9, 29))).toBe(false);
    expect(TimeUtils.isMarketOpen(new Date(2025, 6, 2, 9, 30))).toBe(true);
    expect(TimeUtils.isMarketOpen(new Date(2025, 6, 2, 15, 59))).toBe(true);
    expect(TimeUtils.isMarketOpen(new Date(2025, 6, 2, 16, 0))).toBe(false);
    expect(TimeUtils.isMarketOpen(new Date(2025, 10, 28, 12, 59))).toBe(true);
    expect(TimeUtils.isMarketOpen(new Date(2025, 10, 28, 13, 30))).toBe(false);
    expect(TimeUtils.isMarketOpen(new Date(2025, 6, 5, 11, 0))).toBe(false);
  });

  it('finds the next open from before, during and after a session', () => {
    expect(TimeUtils.nextMarketOpen(new Date(2025, 6, 2, 8, 0))).toEqual(new Date(2025, 6, 2, 9, 30));
    expect(TimeUtils.nextMarketOpen(new Date(2025, 6, 2, 10, 0))).toEqual(new Date(2025, 6, 3, 9, 30));
    expect(TimeUtils.nextMarketOpen(new Date(2025, 3, 17, 17, 0))).toEqual(new Date(2025, 3, 21, 9, 30));
    // Saturday evening: the next open is Monday, not Tuesday.
    expect(TimeUtils.nextMarketOpen(new Date(2025, 6, 5, 17, 0))).toEqual(new Date(2025, 6, 7, 9, 30));
  });

  it('finds the next close', () => {
    expect(TimeUtils.nextMarketClose(new Date(2025, 6, 2, 10, 0))).toEqual(new Date(2025, 6, 2, 16, 0));
    expect(TimeUtils.nextMarketClose(new Date(2025, 10, 28, 10, 0))).toEqual(new Date(2025, 10, 28, 13, 0));
    expect(TimeUtils.nextMarketClose(new Date(2025, 6, 2, 17, 0))).toEqual(new Date(2025, 6, 3, 13, 0));
  });
});

describe('TimeUtils.resample', () => {
  const start = Date.UTC(2025, 0, 2, 14, 30);
  const bars: Bar[] = Array.from({ length: 10 }, (_, i) => ({
    t: new Date(start + i * 60_000),
    o: 100 + i,
    h: 101 + i,
    l: 99 + i,
    c: 100.5 + i,
    v: 10,
  }));

  it('aggregates 1-minute bars into 5-minute bars', () => {
    const out = TimeUtils.resample(bars, '5m');
    expect(out).toHaveLength(2);
    expect(out[0]).toMatchObject({ o: 100, h: 105, l: 99, c: 104.5, v: 50 });
    expect(out[0].t.getTime()).toBe(start);
    expect(out[1]).toMatchObject({ o: 105, h: 110, l: 104, c: 109.5, v: 50 });
  });

  it('handles empty input and rejects bad intervals', () => {
    expect(TimeUtils.resample([], '1h')).toEqual([]);
    expect(() => TimeUtils.resample(bars, '5x')).toThrow('Invalid interval');
    expect(() => TimeUtils.resample(bars, '0m')).toThrow('Invalid interval');
  });

  it('supports hourly and daily buckets', () => {
    expect(TimeUtils.resample(bars, '1h')).toHaveLength(1);
    expect(TimeUtils.resample(bars, '1d')[0].v).toBe(100);
  });
});
