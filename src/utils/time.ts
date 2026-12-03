/**
 * Time and calendar utilities
 */

import { Bar } from '../core';

/** Minutes after midnight for the regular NYSE session. */
const OPEN_MINUTES = 9 * 60 + 30;
const CLOSE_MINUTES = 16 * 60;
const EARLY_CLOSE_MINUTES = 13 * 60;

/** A dated market holiday. */
export interface MarketHoliday {
  /** Local calendar date (time set to midnight). */
  date: Date;
  name: string;
}

function ymd(year: number, month: number, day: number): Date {
  return new Date(year, month, day);
}

function sameDay(a: Date, b: Date): boolean {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}

/** n-th weekday (0 = Sunday) of a month; n = 1 for the first. */
function nthWeekday(year: number, month: number, weekday: number, n: number): Date {
  const first = new Date(year, month, 1).getDay();
  const day = 1 + ((weekday - first + 7) % 7) + (n - 1) * 7;
  return ymd(year, month, day);
}

/** Last given weekday of a month. */
function lastWeekday(year: number, month: number, weekday: number): Date {
  const last = new Date(year, month + 1, 0);
  const offset = (last.getDay() - weekday + 7) % 7;
  return ymd(year, month, last.getDate() - offset);
}

/**
 * NYSE weekend rule for fixed-date holidays: Saturday moves to the preceding
 * Friday, Sunday to the following Monday.
 */
function observed(date: Date): Date {
  const dow = date.getDay();
  if (dow === 6) return ymd(date.getFullYear(), date.getMonth(), date.getDate() - 1);
  if (dow === 0) return ymd(date.getFullYear(), date.getMonth(), date.getDate() + 1);
  return date;
}

const holidayCache = new Map<number, MarketHoliday[]>();

export class TimeUtils {
  /**
   * Gregorian Easter Sunday (anonymous Gregorian algorithm, Meeus/Jones/Butcher).
   */
  static easterSunday(year: number): Date {
    const a = year % 19;
    const b = Math.floor(year / 100);
    const c = year % 100;
    const d = Math.floor(b / 4);
    const e = b % 4;
    const f = Math.floor((b + 8) / 25);
    const g = Math.floor((b - f + 1) / 3);
    const h = (19 * a + b - d - g + 15) % 30;
    const i = Math.floor(c / 4);
    const k = c % 4;
    const l = (32 + 2 * e + 2 * i - h - k) % 7;
    const m = Math.floor((a + 11 * h + 22 * l) / 451);
    const month = Math.floor((h + l - 7 * m + 114) / 31) - 1;
    const day = ((h + l - 7 * m + 114) % 31) + 1;
    return ymd(year, month, day);
  }

  /**
   * Full-day NYSE holidays for a year, in date order.
   *
   * Covers New Year's Day, MLK Day, Presidents' Day, Good Friday, Memorial Day,
   * Juneteenth (from 2022), Independence Day, Labor Day, Thanksgiving and
   * Christmas, with the exchange's weekend observance rules. A New Year's Day
   * that falls on a Saturday is not observed on the preceding Friday, matching
   * NYSE practice. One-off closures (national days of mourning, weather) are not
   * included.
   */
  static holidays(year: number): MarketHoliday[] {
    const cached = holidayCache.get(year);
    if (cached) return cached.map((h) => ({ date: new Date(h.date), name: h.name }));

    const list: MarketHoliday[] = [];
    const newYear = ymd(year, 0, 1);
    if (newYear.getDay() !== 6) list.push({ date: observed(newYear), name: "New Year's Day" });
    list.push({ date: nthWeekday(year, 0, 1, 3), name: 'Martin Luther King Jr. Day' });
    list.push({ date: nthWeekday(year, 1, 1, 3), name: "Washington's Birthday" });
    const easter = this.easterSunday(year);
    list.push({ date: ymd(year, easter.getMonth(), easter.getDate() - 2), name: 'Good Friday' });
    list.push({ date: lastWeekday(year, 4, 1), name: 'Memorial Day' });
    if (year >= 2022) list.push({ date: observed(ymd(year, 5, 19)), name: 'Juneteenth' });
    list.push({ date: observed(ymd(year, 6, 4)), name: 'Independence Day' });
    list.push({ date: nthWeekday(year, 8, 1, 1), name: 'Labor Day' });
    list.push({ date: nthWeekday(year, 10, 4, 4), name: 'Thanksgiving Day' });
    list.push({ date: observed(ymd(year, 11, 25)), name: 'Christmas Day' });
    list.sort((x, y) => x.date.getTime() - y.date.getTime());

    holidayCache.set(year, list);
    return list.map((h) => ({ date: new Date(h.date), name: h.name }));
  }

  /** Name of the NYSE holiday on this calendar day, or `null`. */
  static holidayName(date: Date): string | null {
    // Every observed date falls in its own calendar year (a Saturday New
    // Year's Day is skipped rather than moved back to December 31).
    for (const h of this.holidays(date.getFullYear())) {
      if (sameDay(h.date, date)) return h.name;
    }
    return null;
  }

  /**
   * Check if the date is a full-day NYSE holiday (see {@link holidays}).
   */
  static isHoliday(date: Date): boolean {
    return this.holidayName(date) !== null;
  }

  /**
   * Scheduled 1:00 PM early closes: the day before Independence Day (when it
   * is a trading day), the day after Thanksgiving, and Christmas Eve (when it
   * is a trading day).
   */
  static isEarlyClose(date: Date): boolean {
    if (!this.isTradingDay(date)) return false;
    const year = date.getFullYear();
    const month = date.getMonth();
    const day = date.getDate();

    if (month === 6 && day === 3) return true;
    if (month === 11 && day === 24) return true;
    const thanksgiving = nthWeekday(year, 10, 4, 4);
    if (month === 10 && day === thanksgiving.getDate() + 1) return true;
    return false;
  }

  /**
   * Session close for the day in minutes after midnight (960 for 4:00 PM,
   * 780 for a 1:00 PM early close), or `null` when the market is shut.
   */
  static closeMinutes(date: Date): number | null {
    if (!this.isTradingDay(date)) return null;
    return this.isEarlyClose(date) ? EARLY_CLOSE_MINUTES : CLOSE_MINUTES;
  }

  /**
   * Check if the regular session is open at this moment.
   *
   * The date's local clock is read as US Eastern time; convert first if your
   * process runs in another time zone. Honours holidays and 1:00 PM early
   * closes.
   */
  static isMarketOpen(date: Date): boolean {
    const close = this.closeMinutes(date);
    if (close === null) return false;
    const time = date.getHours() * 60 + date.getMinutes();
    return time >= OPEN_MINUTES && time < close;
  }

  /**
   * Next regular-session open strictly after `date` (9:30 AM local time on the
   * next trading day, or later today if the session has not opened yet).
   */
  static nextMarketOpen(date: Date): Date {
    const candidate = new Date(date);
    candidate.setHours(9, 30, 0, 0);
    if (candidate.getTime() <= date.getTime() || !this.isTradingDay(candidate)) {
      do {
        candidate.setDate(candidate.getDate() + 1);
      } while (!this.isTradingDay(candidate));
    }
    return candidate;
  }

  /**
   * Next regular-session close at or after `date`. During a session this is
   * today's close; otherwise the close of the next trading day.
   */
  static nextMarketClose(date: Date): Date {
    const today = this.closeMinutes(date);
    if (today !== null) {
      const close = new Date(date);
      close.setHours(Math.floor(today / 60), today % 60, 0, 0);
      if (close.getTime() > date.getTime()) return close;
    }
    const open = this.nextMarketOpen(date);
    const minutes = this.closeMinutes(open) ?? CLOSE_MINUTES;
    open.setHours(Math.floor(minutes / 60), minutes % 60, 0, 0);
    return open;
  }

  /**
   * Count trading days between two dates (inclusive).
   * A trading day is any weekday that is not a holiday, independent
   * of intraday market hours.
   */
  static tradingDays(start: Date, end: Date): number {
    let count = 0;
    const current = new Date(start);
    current.setHours(0, 0, 0, 0);
    const last = new Date(end);
    last.setHours(0, 0, 0, 0);

    while (current <= last) {
      if (this.isTradingDay(current)) {
        count++;
      }
      current.setDate(current.getDate() + 1);
    }

    return count;
  }

  /**
   * Check whether a calendar day is a trading day (weekday, non-holiday).
   * Does not consider intraday market hours.
   */
  static isTradingDay(date: Date): boolean {
    const day = date.getDay();
    if (day === 0 || day === 6) return false;
    if (this.isHoliday(date)) return false;
    return true;
  }

  /**
   * Resample bars to different timeframe
   */
  static resample(bars: Bar[], interval: string): Bar[] {
    if (bars.length === 0) return [];
    
    const intervalMinutes = this.parseInterval(interval);
    const resampled: Bar[] = [];
    
    let currentBar: Bar | null = null;
    let currentBucket = 0;
    
    for (const bar of bars) {
      const barBucket = Math.floor(bar.t.getTime() / (intervalMinutes * 60 * 1000));
      
      if (currentBar === null || barBucket !== currentBucket) {
        if (currentBar) {
          resampled.push(currentBar);
        }
        
        currentBar = {
          t: new Date(barBucket * intervalMinutes * 60 * 1000),
          o: bar.o,
          h: bar.h,
          l: bar.l,
          c: bar.c,
          v: bar.v,
          symbol: bar.symbol
        };
        currentBucket = barBucket;
      } else {
        // Update current bar
        currentBar.h = Math.max(currentBar.h, bar.h);
        currentBar.l = Math.min(currentBar.l, bar.l);
        currentBar.c = bar.c;
        currentBar.v += bar.v;
      }
    }
    
    if (currentBar) {
      resampled.push(currentBar);
    }
    
    return resampled;
  }
  
  /**
   * Parse interval string to minutes
   */
  private static parseInterval(interval: string): number {
    const match = interval.match(/^(\d+)([mhd])$/);
    if (!match) throw new Error(`Invalid interval: ${interval}`);
    
    const value = parseInt(match[1], 10);
    if (value <= 0) throw new Error(`Invalid interval: ${interval}`);
    const unit = match[2];
    
    switch (unit) {
      case 'm': return value;
      case 'h': return value * 60;
      case 'd': return value * 60 * 24;
      default: throw new Error(`Invalid interval unit: ${unit}`);
    }
  }
  
  /**
   * Format date as ISO string (YYYY-MM-DD) in UTC.
   */
  static formatDate(date: Date): string {
    return date.toISOString().split('T')[0];
  }
  
  /**
   * Parse date string
   */
  static parseDate(dateStr: string): Date {
    return new Date(dateStr);
  }
  
  /**
   * Get start of day
   */
  static startOfDay(date: Date): Date {
    const result = new Date(date);
    result.setHours(0, 0, 0, 0);
    return result;
  }
  
  /**
   * Get end of day
   */
  static endOfDay(date: Date): Date {
    const result = new Date(date);
    result.setHours(23, 59, 59, 999);
    return result;
  }
  
  /**
   * Add days to date
   */
  static addDays(date: Date, days: number): Date {
    const result = new Date(date);
    result.setDate(result.getDate() + days);
    return result;
  }
  
  /**
   * Add trading days to date
   */
  static addTradingDays(date: Date, days: number): Date {
    let result = new Date(date);
    const step = days < 0 ? -1 : 1;
    let remaining = Math.abs(Math.trunc(days));

    while (remaining > 0) {
      result = this.addDays(result, step);
      if (this.isTradingDay(result)) {
        remaining--;
      }
    }

    return result;
  }
}

