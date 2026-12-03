/**
 * Reading and writing OHLCV bars as CSV.
 *
 * The parser accepts the column layouts produced by common sources (Yahoo
 * Finance downloads, broker exports, pandas `to_csv`) without configuration:
 * headers are matched case-insensitively against a list of aliases, the
 * delimiter is detected from the header line, and timestamps may be ISO
 * strings or Unix epochs in seconds or milliseconds.
 */

import * as fs from 'fs';
import { Bar } from '../core';
import { DataError } from '../core/errors';

export interface CsvParseOptions {
  /** Field delimiter. Detected from the header line when omitted. */
  delimiter?: string;
  /** Symbol to stamp on every bar (overrides a `symbol` column). */
  symbol?: string;
  /**
   * Use the adjusted close column (e.g. Yahoo's "Adj Close") for `c` when
   * present, and scale open/high/low by the same factor. Default `false`.
   */
  adjusted?: boolean;
  /**
   * What to do with a row that cannot be parsed: `'throw'` (default) or
   * `'skip'`.
   */
  onInvalidRow?: 'throw' | 'skip';
  /** Sort bars by time and drop duplicate timestamps (keeps the last). Default `true`. */
  sort?: boolean;
  /** Explicit header-to-field mapping, e.g. `{ t: 'Datetime', c: 'Last' }`. */
  columns?: Partial<Record<CsvField, string>>;
}

export interface CsvWriteOptions {
  /** Field delimiter. Default `,`. */
  delimiter?: string;
  /** Include a `symbol` column. Default: only when any bar has a symbol. */
  includeSymbol?: boolean;
  /** Timestamp format: `'iso'` (default), `'date'` (YYYY-MM-DD, UTC), or `'epoch-ms'`. */
  timeFormat?: 'iso' | 'date' | 'epoch-ms';
}

export type CsvField = 't' | 'o' | 'h' | 'l' | 'c' | 'v' | 'adj' | 'symbol';

const ALIASES: Record<CsvField, string[]> = {
  t: ['t', 'time', 'timestamp', 'date', 'datetime', 'date_time', 'ts', 'open_time', 'opentime'],
  o: ['o', 'open', 'open_price'],
  h: ['h', 'high', 'high_price'],
  l: ['l', 'low', 'low_price'],
  c: ['c', 'close', 'close_price', 'last', 'price', 'equity', 'nav', 'value'],
  v: ['v', 'volume', 'vol', 'qty', 'quantity'],
  adj: ['adj close', 'adj_close', 'adjclose', 'adjusted_close', 'adjusted close', 'adj'],
  symbol: ['symbol', 'ticker', 'sym', 'instrument'],
};

function normalizeHeader(h: string): string {
  return h.trim().replace(/^\uFEFF/, '').replace(/^"|"$/g, '').trim().toLowerCase();
}

function detectDelimiter(headerLine: string): string {
  const candidates = [',', ';', '\t', '|'];
  let best = ',';
  let bestCount = 0;
  for (const d of candidates) {
    const count = splitCsvLine(headerLine, d).length;
    if (count > bestCount) {
      best = d;
      bestCount = count;
    }
  }
  return best;
}

/** Split one CSV line, honouring double-quoted fields and `""` escapes. */
export function splitCsvLine(line: string, delimiter = ','): string[] {
  const out: string[] = [];
  let field = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"') {
        if (line[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (line.startsWith(delimiter, i)) {
      out.push(field);
      field = '';
      i += delimiter.length - 1;
    } else {
      field += ch;
    }
  }
  out.push(field);
  return out;
}

/**
 * Parse a timestamp cell. Numbers are read as Unix epochs: values below 1e11
 * are seconds, larger values milliseconds. A bare `YYYY-MM-DD` date is read as
 * UTC midnight.
 */
export function parseTimestamp(raw: string): Date | null {
  const s = raw.trim();
  if (s === '') return null;
  if (/^-?\d+(\.\d+)?$/.test(s)) {
    const n = Number(s);
    if (!Number.isFinite(n)) return null;
    return new Date(Math.abs(n) < 1e11 ? n * 1000 : n);
  }
  const d = new Date(/^\d{4}-\d{2}-\d{2}$/.test(s) ? `${s}T00:00:00Z` : s);
  return Number.isNaN(d.getTime()) ? null : d;
}

function parseNumber(raw: string | undefined): number {
  if (raw === undefined) return NaN;
  const s = raw.trim().replace(/,/g, '');
  if (s === '' || s.toLowerCase() === 'null' || s.toLowerCase() === 'nan') return NaN;
  return Number(s);
}

function resolveColumns(
  headers: string[],
  explicit: Partial<Record<CsvField, string>> | undefined
): Partial<Record<CsvField, number>> {
  const normalized = headers.map(normalizeHeader);
  const idx: Partial<Record<CsvField, number>> = {};
  for (const field of Object.keys(ALIASES) as CsvField[]) {
    const wanted = explicit?.[field];
    if (wanted !== undefined) {
      const i = normalized.indexOf(wanted.toLowerCase());
      if (i < 0) throw new DataError(`CSV column "${wanted}" for field "${field}" not found`);
      idx[field] = i;
      continue;
    }
    for (const alias of ALIASES[field]) {
      const i = normalized.indexOf(alias);
      if (i >= 0) {
        idx[field] = i;
        break;
      }
    }
  }
  return idx;
}

/**
 * Parse CSV text into bars.
 *
 * Requires a header row with at least a time column and a close column. Open,
 * high and low default to the close when absent, and volume defaults to 0.
 *
 * @example
 * const bars = parseBarsCsv(fs.readFileSync('AAPL.csv', 'utf8'), { symbol: 'AAPL' });
 */
export function parseBarsCsv(text: string, options: CsvParseOptions = {}): Bar[] {
  const lines = text.split(/\r?\n/).filter((l) => l.trim() !== '' && !l.trimStart().startsWith('#'));
  if (lines.length === 0) return [];

  const delimiter = options.delimiter ?? detectDelimiter(lines[0]);
  const headers = splitCsvLine(lines[0], delimiter);
  const col = resolveColumns(headers, options.columns);

  if (col.t === undefined) throw new DataError(`CSV has no time column (headers: ${headers.join(', ')})`);
  if (col.c === undefined && col.adj === undefined) {
    throw new DataError(`CSV has no close column (headers: ${headers.join(', ')})`);
  }

  const onInvalid = options.onInvalidRow ?? 'throw';
  const useAdjusted = options.adjusted === true && col.adj !== undefined;
  const bars: Bar[] = [];

  for (let row = 1; row < lines.length; row++) {
    const cells = splitCsvLine(lines[row], delimiter);
    const t = parseTimestamp(cells[col.t] ?? '');
    const rawClose = col.c !== undefined ? parseNumber(cells[col.c]) : parseNumber(cells[col.adj]);
    const adjClose = col.adj !== undefined ? parseNumber(cells[col.adj]) : NaN;

    if (t === null || !Number.isFinite(rawClose)) {
      if (onInvalid === 'skip') continue;
      throw new DataError(`Invalid CSV row ${row + 1}: ${lines[row]}`);
    }

    let o = col.o !== undefined ? parseNumber(cells[col.o]) : rawClose;
    let h = col.h !== undefined ? parseNumber(cells[col.h]) : rawClose;
    let l = col.l !== undefined ? parseNumber(cells[col.l]) : rawClose;
    let c = rawClose;
    const v = col.v !== undefined ? parseNumber(cells[col.v]) : 0;

    if (![o, h, l].every(Number.isFinite)) {
      if (onInvalid === 'skip') continue;
      throw new DataError(`Invalid CSV row ${row + 1}: ${lines[row]}`);
    }

    if (useAdjusted && Number.isFinite(adjClose) && rawClose !== 0) {
      const factor = adjClose / rawClose;
      o *= factor;
      h *= factor;
      l *= factor;
      c = adjClose;
    }

    const bar: Bar = { t, o, h, l, c, v: Number.isFinite(v) ? v : 0 };
    const symbol = options.symbol ?? (col.symbol !== undefined ? cells[col.symbol]?.trim() : undefined);
    if (symbol) bar.symbol = symbol;
    bars.push(bar);
  }

  if (options.sort === false) return bars;

  bars.sort((a, b) => a.t.getTime() - b.t.getTime());
  const deduped: Bar[] = [];
  for (const bar of bars) {
    const last = deduped[deduped.length - 1];
    if (last && last.t.getTime() === bar.t.getTime() && last.symbol === bar.symbol) {
      deduped[deduped.length - 1] = bar;
    } else {
      deduped.push(bar);
    }
  }
  return deduped;
}

function quote(cell: string, delimiter: string): string {
  return cell.includes(delimiter) || cell.includes('"') || cell.includes('\n')
    ? `"${cell.replace(/"/g, '""')}"`
    : cell;
}

/** Serialize bars to CSV text with a `time,open,high,low,close,volume` header. */
export function barsToCsv(bars: readonly Bar[], options: CsvWriteOptions = {}): string {
  const d = options.delimiter ?? ',';
  const includeSymbol = options.includeSymbol ?? bars.some((b) => b.symbol !== undefined);
  const fmt = options.timeFormat ?? 'iso';

  const header = ['time', 'open', 'high', 'low', 'close', 'volume'];
  if (includeSymbol) header.push('symbol');
  const out = [header.join(d)];

  for (const b of bars) {
    const time =
      fmt === 'epoch-ms' ? String(b.t.getTime()) : fmt === 'date' ? b.t.toISOString().slice(0, 10) : b.t.toISOString();
    const row = [time, String(b.o), String(b.h), String(b.l), String(b.c), String(b.v)];
    if (includeSymbol) row.push(quote(b.symbol ?? '', d));
    out.push(row.join(d));
  }
  return out.join('\n') + '\n';
}

/** Read and parse a CSV file of bars (Node.js only). */
export function readBarsCsv(path: string, options: CsvParseOptions = {}): Bar[] {
  return parseBarsCsv(fs.readFileSync(path, 'utf8'), options);
}

/** Write bars to a CSV file (Node.js only). */
export function writeBarsCsv(path: string, bars: readonly Bar[], options: CsvWriteOptions = {}): void {
  fs.writeFileSync(path, barsToCsv(bars, options), 'utf8');
}
