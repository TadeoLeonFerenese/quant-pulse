export interface OhlcCandle {
  readonly timestampMs: number;
  readonly dateLabel: string;
  readonly open: number;
  readonly high: number;
  readonly low: number;
  readonly close: number;
  readonly volume: number | null;
}

export type BinanceKlineInterval = '1h' | '4h' | '1d' | '1w';

export type InvestmentChartPeriod = '1S' | '1M' | '3M' | '6M' | '1A';
