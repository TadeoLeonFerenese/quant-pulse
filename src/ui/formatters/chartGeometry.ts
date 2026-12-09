import type { InvestmentChartPeriod, OhlcCandle } from '@/domain/charts/types';

const DAY_MS = 86_400_000;

const PERIOD_DAYS: Readonly<Record<InvestmentChartPeriod, number>> = {
  '1S': 7,
  '1M': 30,
  '3M': 90,
  '6M': 180,
  '1A': 365,
};

export interface PriceBounds {
  readonly min: number;
  readonly max: number;
  readonly range: number;
  readonly ticks: readonly number[];
}

export function sliceCandlesByPeriod(
  candles: readonly OhlcCandle[],
  period: InvestmentChartPeriod,
): readonly OhlcCandle[] {
  if (candles.length <= 2) {
    return candles;
  }
  const latest = candles[candles.length - 1];
  if (latest === undefined) {
    return candles;
  }
  const cutoffMs = latest.timestampMs - PERIOD_DAYS[period] * DAY_MS;
  const sliced = candles.filter((candle) => candle.timestampMs >= cutoffMs);
  return sliced.length >= 2 ? sliced : candles.slice(-2);
}

export function computePriceBounds(candles: readonly OhlcCandle[], tickCount = 4): PriceBounds {
  let rawMin = Number.POSITIVE_INFINITY;
  let rawMax = Number.NEGATIVE_INFINITY;

  for (const candle of candles) {
    if (candle.low < rawMin) rawMin = candle.low;
    if (candle.high > rawMax) rawMax = candle.high;
  }

  if (!Number.isFinite(rawMin) || !Number.isFinite(rawMax)) {
    return { min: 0, max: 1, range: 1, ticks: [1, 0.67, 0.33, 0] };
  }

  const spread = rawMax - rawMin;
  const pad = spread > 1e-9 ? spread * 0.08 : Math.max(Math.abs(rawMax) * 0.02, 0.5);
  const min = Math.max(0, rawMin - pad);
  const max = rawMax + pad;
  const range = Math.max(max - min, 1e-9);

  const steps = Math.max(2, tickCount);
  const ticks = Array.from({ length: steps }, (_, idx) => max - (idx / (steps - 1)) * range);

  return { min, max, range, ticks };
}

export function computePeriodChangePct(candles: readonly OhlcCandle[]): number | null {
  if (candles.length === 0) {
    return null;
  }
  const first = candles[0];
  const last = candles[candles.length - 1];
  if (first === undefined || last === undefined || first.open <= 0) {
    return null;
  }
  return ((last.close - first.open) / first.open) * 100;
}

export function resolveHoveredCandleIndex(
  clientX: number,
  rectLeft: number,
  rectWidth: number,
  plotLeft: number,
  plotWidth: number,
  viewBoxWidth: number,
  count: number,
): number {
  if (count <= 1) {
    return 0;
  }
  if (rectWidth <= 0) {
    return count - 1;
  }
  const svgX = ((clientX - rectLeft) / rectWidth) * viewBoxWidth;
  const normalized = (svgX - plotLeft) / Math.max(plotWidth, 1);
  const clamped = Math.max(0, Math.min(1, normalized));
  return Math.round(clamped * (count - 1));
}

export function formatCompactAxisPrice(value: number): string {
  const abs = Math.abs(value);
  if (abs >= 1_000_000) return `${(value / 1_000_000).toFixed(2)}M`;
  if (abs >= 100_000) return `${(value / 1_000).toFixed(1)}K`;
  if (abs >= 1_000) return value.toFixed(0);
  if (abs >= 10) return value.toFixed(2);
  if (abs >= 1) return value.toFixed(3);
  return value.toFixed(4);
}
