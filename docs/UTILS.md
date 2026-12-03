# Utilities Package

The utils module (`src/utils`) provides a collection of mathematical, statistical, and time-related utilities essential for quantitative finance and algorithmic trading.

## Math Utilities (`MathUtils`)

Core mathematical functions optimized for financial time series.

### Basic Statistics
- `mean(data: number[]): number`
- `std(data: number[], useSample?: boolean): number`
- `variance(data: number[], useSample?: boolean): number`
- `median(data: number[]): number`

### Advanced Statistics
- `skewness(data: number[]): number`
- `kurtosis(data: number[]): number`
- `percentile(data: number[], p: number): number`
- `correlation(x: number[], y: number[]): number`
- `covariance(x: number[], y: number[]): number`

### Operations
- `cumsum(data: number[]): number[]`
- `diff(data: number[]): number[]`
- `movingAverage(data: number[], period: number): number[]`

## Statistical Tests (`StatUtils`)

Hypothesis testing and distribution analysis.

### Normality & Stationarity
- `jarqueBera(data: number[]): number` - Tests for normality.
- `adfTest(data: number[], maxLag?: number): number` - Augmented Dickey-Fuller test for stationarity.

### Comparisons
- `tTest(sample1: number[], sample2: number[]): number` - Independent two-sample t-test.

### Distributions
- `normalCDF(x: number, mean?: number, std?: number): number`
- `normalPDF(x: number, mean?: number, std?: number): number`

### Resampling
- `bootstrap(data: number[], statistic: (d: number[]) => number, iterations?: number, ci?: number): { lower: number, mean: number, upper: number }`

## Time Utilities (`TimeUtils`)

An NYSE trading calendar plus date helpers. Dates are read in the process's local time zone, which is assumed to be US Eastern for the session-hour functions; convert first if you run elsewhere.

### Holidays and sessions
- `holidays(year): { date, name }[]` - full-day NYSE closures: New Year's Day, Martin Luther King Jr. Day, Washington's Birthday, Good Friday, Memorial Day, Juneteenth (from 2022), Independence Day, Labor Day, Thanksgiving and Christmas. Saturday holidays are observed on Friday and Sunday holidays on Monday, except that a Saturday New Year's Day is not observed. One-off closures (national days of mourning, weather) are not included.
- `holidayName(date): string | null`, `isHoliday(date): boolean`
- `easterSunday(year): Date`
- `isTradingDay(date): boolean` - weekday and not a holiday
- `isEarlyClose(date): boolean` - 1:00 PM closes on July 3, the day after Thanksgiving and December 24, when those are trading days
- `closeMinutes(date): number | null` - 960 (4:00 PM), 780 (1:00 PM) or `null` when closed
- `isMarketOpen(date): boolean` - between 9:30 AM and the day's close
- `nextMarketOpen(date): Date` - the next 9:30 AM session start strictly after `date`
- `nextMarketClose(date): Date` - today's close if the session is still running, otherwise the next trading day's close

### Date arithmetic
- `addDays(date, days): Date`
- `addTradingDays(date, days): Date` - negative `days` step backwards
- `tradingDays(start, end): number` - inclusive count

### Formatting and bars
- `formatDate(date): string` - `YYYY-MM-DD` in UTC
- `parseDate(text): Date`, `startOfDay(date)`, `endOfDay(date)`
- `resample(bars, interval): Bar[]` - aggregate to `Nm`, `Nh` or `Nd` buckets (UTC-aligned)

## Example Usage

```typescript
import { MathUtils, StatUtils, TimeUtils } from 'meridianalgo';

// Calculate Sharpe Ratio components
const returns = [0.01, -0.02, 0.015, 0.005, -0.01];
const avgReturn = MathUtils.mean(returns);
const vol = MathUtils.std(returns);

// Check if market is open
if (TimeUtils.isMarketOpen(new Date())) {
  console.log("Trading active");
}

// Perform normality test
const jbStat = StatUtils.jarqueBera(returns);
if (jbStat > 5.99) {
  console.log("Data is likely not normally distributed");
}
```
