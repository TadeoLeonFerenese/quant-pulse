import { describe, expect, it } from 'vitest';
import type { OhlcCandle } from '@/domain/charts/types';
import { computePeriodChangePct, computePriceBounds, sliceCandlesByPeriod } from './chartGeometry';

const DAY_MS = 86_400_000;

function makeDailySeries(count: number, startPrice = 100): readonly OhlcCandle[] {
  const startMs = Date.UTC(2026, 0, 1);
  return Array.from({ length: count }, (_, idx) => {
    const open = startPrice + idx;
    const close = open + (idx % 2 === 0 ? 2 : -1);
    return {
      timestampMs: startMs + idx * DAY_MS,
      dateLabel: `D${String(idx + 1)}`,
      open,
      high: Math.max(open, close) + 1,
      low: Math.min(open, close) - 1,
      close,
      volume: 1_000 + idx * 10,
    };
  });
}

describe('chartGeometry', () => {
  it('slices candles by calendar period relative to the latest candle while keeping at least 2 points', () => {
    const series = makeDailySeries(200);
    const week = sliceCandlesByPeriod(series, '1S');
    const month = sliceCandlesByPeriod(series, '1M');
    const quarter = sliceCandlesByPeriod(series, '3M');

    expect(week.length).toBeGreaterThanOrEqual(7);
    expect(week.length).toBeLessThanOrEqual(9);
    expect(month.length).toBeGreaterThan(week.length);
    expect(month.length).toBeLessThanOrEqual(32);
    expect(quarter.length).toBeGreaterThan(month.length);
  });

  it('computes safe Y bounds and 4 ticks even for a completely flat price series', () => {
    const flat: readonly OhlcCandle[] = [
      { timestampMs: 1, dateLabel: '01/12', open: 100, high: 100, low: 100, close: 100, volume: 0 },
      { timestampMs: 2, dateLabel: '02/12', open: 100, high: 100, low: 100, close: 100, volume: 0 },
    ];
    const bounds = computePriceBounds(flat);
    expect(bounds.max).toBeGreaterThan(100);
    expect(bounds.min).toBeLessThan(100);
    expect(bounds.range).toBeGreaterThan(0);
    expect(bounds.ticks).toHaveLength(4);
  });

  it('computes period percentage change from first open to last close', () => {
    const candles: readonly OhlcCandle[] = [
      { timestampMs: 1, dateLabel: '01/12', open: 100, high: 105, low: 98, close: 102, volume: 10 },
      {
        timestampMs: 2,
        dateLabel: '02/12',
        open: 102,
        high: 112,
        low: 101,
        close: 110,
        volume: 20,
      },
    ];
    expect(computePeriodChangePct(candles)).toBeCloseTo(10, 4);
    expect(computePeriodChangePct([])).toBeNull();
  });
});
