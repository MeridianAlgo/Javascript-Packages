# Data Package

The data module (`src/data`) provides adapters for various financial data providers and a unified `DataManager` to handle fetching and caching.

## Data Manager

The `DataManager` acts as a central hub for multiple data sources.

```typescript
import { DataManager, YahooAdapter, PolygonAdapter } from 'meridianalgo';

const manager = new DataManager(new Map([
  ['yahoo', new YahooAdapter()],
  ['polygon', new PolygonAdapter({ apiKey: 'YOUR_API_KEY' })]
]));

const bars = await manager.fetch('yahoo', 'AAPL', {
  start: '2023-01-01',
  interval: '1d'
});
```

## Supported Adapters

### Yahoo Finance (`YahooAdapter`)
Free, limited data for stocks and ETFs. Use `yahoo-finance2` under the hood.

### Polygon.io (`PolygonAdapter`)
Professional-grade data for stocks, options, and forex.

### Alpaca (`AlpacaAdapter`)
Stock and crypto data, integration with Alpaca trading API.

### Binance (`BinanceAdapter`)
Real-time and historical crypto data from Binance.

## CSV Files

`readBarsCsv`, `parseBarsCsv`, `writeBarsCsv` and `barsToCsv` load and save OHLCV bars without any configuration for the common layouts.

```typescript
import { readBarsCsv, parseBarsCsv, writeBarsCsv } from 'meridianalgo';

const bars = readBarsCsv('AAPL.csv', { symbol: 'AAPL' });     // Yahoo Finance download
const adjusted = readBarsCsv('AAPL.csv', { adjusted: true }); // use Adj Close, scale O/H/L to match
const fromText = parseBarsCsv(text, { onInvalidRow: 'skip' });
writeBarsCsv('out.csv', bars, { timeFormat: 'date' });
```

What the parser handles:

- **Headers** are matched case-insensitively. Time: `t`, `time`, `timestamp`, `date`, `datetime`, `open_time`. Prices: `open`/`o`, `high`/`h`, `low`/`l`, `close`/`c`/`last`/`price` (and `equity`, `nav`, `value` as a last resort). Volume: `volume`/`v`/`vol`. Adjusted close: `adj close`, `adj_close`, `adjusted_close`. Symbol: `symbol`, `ticker`. Override any of these with `columns: { t: 'When', c: 'Px' }`.
- **Only time and close are required.** Missing open/high/low default to the close and missing volume to 0, so an equity curve (`date,equity`) loads as bars.
- **Delimiters** `,` `;` tab and `|` are detected from the header line.
- **Timestamps** may be ISO strings, `YYYY-MM-DD` (read as UTC midnight), or Unix epochs. Numbers below 1e11 are seconds, larger ones milliseconds.
- **Quoted fields**, `""` escapes, thousands separators (`1,234.50`), a UTF-8 byte-order mark, CRLF line endings and `#` comment lines.
- **Order and duplicates.** Rows are sorted by time and duplicate timestamps keep the last row. Pass `sort: false` to keep file order.
- **Bad rows** throw a `DataError` naming the line, or are skipped with `onInvalidRow: 'skip'`.

`barsToCsv` writes `time,open,high,low,close,volume` (plus `symbol` when any bar has one). `timeFormat` is `'iso'` (default), `'date'` or `'epoch-ms'`.

## Custom Adapters

You can implement your own adapter by following the `DataAdapter` interface.

```typescript
export interface DataAdapter {
  id: string;
  ohlcv(symbol: string, options: DataOptions): Promise<Bar[]>;
  quotes?(symbol: string, options: DataOptions): Promise<Quote[]>;
  trades?(symbol: string, options: DataOptions): Promise<Trade[]>;
}
```

## Data Types

- `Bar`: OHLCV (Open, High, Low, Close, Volume) data.
- `Quote`: Bid/Ask data.
- `Trade`: Execution data.
- `Interval`: Support for '1m', '5m', '15m', '1h', '1d', '1wk'.
