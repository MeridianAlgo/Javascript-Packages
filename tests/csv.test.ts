import { describe, it, expect } from '@jest/globals';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import {
  parseBarsCsv,
  barsToCsv,
  readBarsCsv,
  writeBarsCsv,
  splitCsvLine,
  parseTimestamp,
} from '../src/data/csv';
import { DataError } from '../src/core/errors';

const YAHOO = `Date,Open,High,Low,Close,Adj Close,Volume
2024-01-03,184.22,185.88,183.43,184.25,183.50,58414500
2024-01-02,187.15,188.44,183.89,185.64,184.88,82488700
`;

describe('parseBarsCsv', () => {
  it('reads a Yahoo Finance download and sorts it by date', () => {
    const bars = parseBarsCsv(YAHOO, { symbol: 'AAPL' });
    expect(bars).toHaveLength(2);
    expect(bars[0].t.toISOString()).toBe('2024-01-02T00:00:00.000Z');
    expect(bars[0]).toMatchObject({ o: 187.15, h: 188.44, l: 183.89, c: 185.64, v: 82488700, symbol: 'AAPL' });
  });

  it('can use the adjusted close and scale OHL to match', () => {
    const [first] = parseBarsCsv(YAHOO, { adjusted: true });
    const factor = 184.88 / 185.64;
    expect(first.c).toBeCloseTo(184.88, 10);
    expect(first.o).toBeCloseTo(187.15 * factor, 10);
    expect(first.h).toBeCloseTo(188.44 * factor, 10);
  });

  it('detects semicolon and tab delimiters and short headers', () => {
    const semi = 't;o;h;l;c;v\n1704153600;1;2;0.5;1.5;100\n';
    expect(parseBarsCsv(semi)[0]).toMatchObject({ o: 1, h: 2, l: 0.5, c: 1.5, v: 100 });
    const tab = 'timestamp\tclose\n1704153600000\t42\n';
    const [bar] = parseBarsCsv(tab);
    expect(bar.t.getTime()).toBe(1704153600000);
    expect(bar).toMatchObject({ o: 42, h: 42, l: 42, c: 42, v: 0 });
  });

  it('handles quoted fields, thousands separators, BOMs, CRLF and comments', () => {
    const text = '\uFEFF"Date","Close","Volume","Symbol"\r\n# exported 2024-01-05\r\n"2024-01-02","1,234.50","1,000","BRK ""B"""\r\n';
    const [bar] = parseBarsCsv(text);
    expect(bar.c).toBe(1234.5);
    expect(bar.v).toBe(1000);
    expect(bar.symbol).toBe('BRK "B"');
  });

  it('drops duplicate timestamps, keeping the last row', () => {
    const text = 'date,close\n2024-01-02,1\n2024-01-02,2\n2024-01-03,3\n';
    expect(parseBarsCsv(text).map((b) => b.c)).toEqual([2, 3]);
    expect(parseBarsCsv(text, { sort: false })).toHaveLength(3);
  });

  it('reads equity curves through the close aliases or an explicit column', () => {
    expect(parseBarsCsv('date,equity\n2024-01-02,100000\n')[0].c).toBe(100000);
    const custom = 'when,px,size\n2024-01-02,10,5\n';
    expect(parseBarsCsv(custom, { columns: { t: 'when', c: 'px', v: 'size' } })[0]).toMatchObject({ c: 10, v: 5 });
    expect(() => parseBarsCsv(custom, { columns: { t: 'missing' } })).toThrow(DataError);
  });

  it('throws or skips on bad rows', () => {
    const text = 'date,close\n2024-01-02,1\nnot-a-date,2\n2024-01-04,\n2024-01-05,5\n';
    expect(() => parseBarsCsv(text)).toThrow(/row 3/);
    expect(parseBarsCsv(text, { onInvalidRow: 'skip' }).map((b) => b.c)).toEqual([1, 5]);
    expect(() => parseBarsCsv('date,open,close\n2024-01-02,x,1\n')).toThrow(DataError);
  });

  it('requires time and close columns', () => {
    expect(() => parseBarsCsv('open,close\n1,2\n')).toThrow(/time column/);
    expect(() => parseBarsCsv('date,open\n2024-01-02,2\n')).toThrow(/close column/);
    expect(parseBarsCsv('')).toEqual([]);
  });
});

describe('barsToCsv and file helpers', () => {
  it('round-trips through text', () => {
    const bars = parseBarsCsv(YAHOO, { symbol: 'AAPL' });
    const text = barsToCsv(bars);
    expect(text.split('\n')[0]).toBe('time,open,high,low,close,volume,symbol');
    expect(parseBarsCsv(text)).toEqual(bars);
  });

  it('supports date-only and epoch timestamps and custom delimiters', () => {
    const bars = parseBarsCsv(YAHOO);
    expect(barsToCsv(bars, { timeFormat: 'date' }).split('\n')[1].startsWith('2024-01-02,')).toBe(true);
    expect(barsToCsv(bars, { timeFormat: 'epoch-ms', delimiter: ';' }).split('\n')[1].split(';')[0]).toBe('1704153600000');
    expect(barsToCsv(bars).includes('symbol')).toBe(false);
  });

  it('reads and writes files', () => {
    const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'ma-csv-')), 'bars.csv');
    const bars = parseBarsCsv(YAHOO);
    writeBarsCsv(file, bars);
    expect(readBarsCsv(file)).toEqual(bars);
  });
});

describe('CSV primitives', () => {
  it('splits lines with quotes and multi-character delimiters', () => {
    expect(splitCsvLine('a,"b,c",d')).toEqual(['a', 'b,c', 'd']);
    expect(splitCsvLine('a||b', '||')).toEqual(['a', 'b']);
    expect(splitCsvLine('')).toEqual(['']);
  });

  it('parses seconds, milliseconds, dates and garbage', () => {
    expect(parseTimestamp('1704153600')?.getTime()).toBe(1704153600000);
    expect(parseTimestamp('1704153600000')?.getTime()).toBe(1704153600000);
    expect(parseTimestamp('2024-01-02')?.toISOString()).toBe('2024-01-02T00:00:00.000Z');
    expect(parseTimestamp('2024-01-02T15:30:00Z')?.getUTCHours()).toBe(15);
    expect(parseTimestamp('')).toBeNull();
    expect(parseTimestamp('soon')).toBeNull();
  });
});
