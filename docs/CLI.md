# Command-Line Interface

Installing the package adds a `meridianalgo` command. Run it with `npx` or install globally:

```bash
npx meridianalgo --help
npm install -g meridianalgo
```

## `report`

Prints a performance report for a CSV file of prices or portfolio values.

```bash
meridianalgo report <file> [options]
```

The file needs a header row with a date column and a value column. Any of these header names work (case-insensitive): `date`, `time`, `timestamp`, `datetime` for the date, and `close`, `adj close`, `price`, `last`, `equity`, `nav`, `value` for the value. Dates can be ISO strings or Unix epochs in seconds or milliseconds.

| Option | Description |
| --- | --- |
| `-b, --benchmark <file>` | Benchmark CSV in the same format. Rows are matched by calendar date (UTC); dates missing from either file are dropped. Adds beta, alpha, correlation, tracking error, information ratio and capture ratios. |
| `-c, --column <name>` | Use this column as the value series instead of the default lookup. Applies to both files. |
| `--rf <rate>` | Annual risk-free rate for Sharpe, Sortino and alpha, e.g. `0.04`. Default `0`. |
| `--periods-per-year <n>` | Observations per year. By default this is inferred from the dates: 252 for weekday data, 365 for daily data that includes weekends, 52 weekly, 12 monthly. |
| `--json` | Print the full report object as JSON instead of text. |

```bash
meridianalgo report AAPL.csv
meridianalgo report equity.csv --benchmark SPY.csv --rf 0.04
meridianalgo report equity.csv --column nav --json > report.json
```

The text output lists headline statistics, the five deepest drawdowns with their peak, trough and recovery dates, and a monthly returns table. See [REPORTS.md](./REPORTS.md) for what each figure means.

Exit code is `0` on success and `1` if the file cannot be read or has fewer than two rows.

## `backtest`

Runs a built-in strategy on daily Yahoo Finance data and prints the result as JSON. Needs network access.

```bash
meridianalgo backtest --symbol AAPL --start 2023-01-01 --end 2023-12-31 --strategy trend-following
```

| Option | Default | Description |
| --- | --- | --- |
| `-s, --symbol <symbol>` | `AAPL` | Ticker to fetch |
| `--start <date>` | `2023-01-01` | First date (YYYY-MM-DD) |
| `--end <date>` | `2023-12-31` | Last date (YYYY-MM-DD) |
| `--strategy <name>` | `trend-following` | `trend-following` (EMA crossover) or `mean-reversion` (Bollinger) |
| `--fast <n>` | `10` | Fast moving-average period (trend-following) |
| `--slow <n>` | `30` | Slow period; also the Bollinger lookback for mean-reversion |
| `--cash <n>` | `100000` | Starting cash |
| `--commission <n>` | `1` | Commission per trade |
| `--slippage <n>` | `5` | Slippage in basis points |

## `init`

Creates a new project directory with `package.json`, `tsconfig.json`, `index.ts` and a README.

```bash
meridianalgo init my-project                     # indicator example
meridianalgo init my-strategy --template strategy  # backtest example
```

The generated `package.json` depends on the same version of `meridianalgo` as the CLI that created it.

## `--version`

Prints the installed package version.
