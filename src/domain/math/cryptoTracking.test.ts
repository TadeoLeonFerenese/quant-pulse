import { describe, expect, it } from 'vitest';
import {
  evaluateCryptoTracking,
  summarizeCryptoPortfolio,
  type CryptoTrackingEntry,
} from './cryptoTracking';

describe('cryptoTracking math engine', () => {
  it('computes full P&L, invested/current USD, target/stop distances, and range progress', () => {
    const entry: CryptoTrackingEntry = {
      symbol: 'ADA',
      entryPrice: 0.5,
      quantity: 1_000,
      targetPrice: 1.0,
      stopLossPrice: 0.4,
      updatedAtMs: 1_000,
    };

    const metrics = evaluateCryptoTracking(entry, 0.7);
    expect(metrics).not.toBeNull();
    expect(metrics?.investedUsd).toBeCloseTo(500, 6);
    expect(metrics?.currentValueUsd).toBeCloseTo(700, 6);
    expect(metrics?.pnlUsd).toBeCloseTo(200, 6);
    expect(metrics?.pnlPct).toBeCloseTo(0.4, 6);
    expect(metrics?.distanceToTargetPct).toBeCloseTo((1.0 - 0.7) / 0.7, 6);
    expect(metrics?.distanceToStopPct).toBeCloseTo((0.7 - 0.4) / 0.7, 6);
    expect(metrics?.rangeProgressPct).toBeCloseTo((0.7 - 0.4) / (1.0 - 0.4), 6);
    expect(metrics?.alertStatus).toBe('NONE');
  });

  it('triggers TARGET_HIT, STOP_HIT, APPROACHING_TARGET, and APPROACHING_STOP accurately', () => {
    const base: CryptoTrackingEntry = {
      symbol: 'BTC',
      targetPrice: 100_000,
      stopLossPrice: 80_000,
      updatedAtMs: 1_000,
    };

    // Hit target
    expect(evaluateCryptoTracking(base, 100_000)?.alertStatus).toBe('TARGET_HIT');
    expect(evaluateCryptoTracking(base, 105_000)?.alertStatus).toBe('TARGET_HIT');
    expect(evaluateCryptoTracking(base, 105_000)?.rangeProgressPct).toBe(1);

    // Hit stop
    expect(evaluateCryptoTracking(base, 80_000)?.alertStatus).toBe('STOP_HIT');
    expect(evaluateCryptoTracking(base, 75_000)?.alertStatus).toBe('STOP_HIT');
    expect(evaluateCryptoTracking(base, 75_000)?.rangeProgressPct).toBe(0);

    // Approaching target (within 5% below target: (100000 - 96000) / 96000 = 4.17%)
    expect(evaluateCryptoTracking(base, 96_000)?.alertStatus).toBe('APPROACHING_TARGET');

    // Approaching stop (within 5% above stop: (83000 - 80000) / 83000 = 3.61%)
    expect(evaluateCryptoTracking(base, 83_000)?.alertStatus).toBe('APPROACHING_STOP');
  });

  it('supports partial configs (entryPrice-only, quantity-only, or watch-only)', () => {
    const entryOnly = evaluateCryptoTracking(
      { symbol: 'ETH', entryPrice: 2_000, updatedAtMs: 1_000 },
      2_500,
    );
    expect(entryOnly?.pnlPct).toBeCloseTo(0.25, 6);
    expect(entryOnly?.investedUsd).toBeNull();
    expect(entryOnly?.pnlUsd).toBeNull();

    const qtyOnly = evaluateCryptoTracking(
      { symbol: 'SOL', quantity: 10, updatedAtMs: 1_000 },
      150,
    );
    expect(qtyOnly?.currentValueUsd).toBeCloseTo(1_500, 6);
    expect(qtyOnly?.pnlUsd).toBeNull();
    expect(qtyOnly?.pnlPct).toBeNull();

    const watchOnly = evaluateCryptoTracking({ symbol: 'LINK', updatedAtMs: 1_000 }, 15);
    expect(watchOnly?.entryPrice).toBeNull();
    expect(watchOnly?.targetPrice).toBeNull();
    expect(watchOnly?.alertStatus).toBe('NONE');
    expect(watchOnly?.rangeProgressPct).toBeNull();
  });

  it('returns null for non-positive or non-finite current prices and sanitizes invalid config fields', () => {
    const entry: CryptoTrackingEntry = {
      symbol: 'ADA',
      entryPrice: -1,
      quantity: Number.NaN,
      targetPrice: 0,
      stopLossPrice: Number.POSITIVE_INFINITY,
      updatedAtMs: 1_000,
    };

    expect(evaluateCryptoTracking(entry, 0)).toBeNull();
    expect(evaluateCryptoTracking(entry, -10)).toBeNull();
    expect(evaluateCryptoTracking(entry, Number.NaN)).toBeNull();

    const sanitized = evaluateCryptoTracking(entry, 0.7);
    expect(sanitized?.entryPrice).toBeNull();
    expect(sanitized?.quantity).toBeNull();
    expect(sanitized?.targetPrice).toBeNull();
    expect(sanitized?.stopLossPrice).toBeNull();
  });

  it('returns null rangeProgressPct when stopLossPrice >= targetPrice', () => {
    const inverted = evaluateCryptoTracking(
      { symbol: 'ADA', stopLossPrice: 1.0, targetPrice: 0.8, updatedAtMs: 1_000 },
      0.9,
    );
    expect(inverted?.rangeProgressPct).toBeNull();
  });

  it('summarizes portfolio across tracked coins with accurate cost-basis P&L and triggered alerts count', () => {
    const entries: readonly CryptoTrackingEntry[] = [
      {
        symbol: 'BTC',
        entryPrice: 50_000,
        quantity: 0.1, // invested 5,000 -> current 6,000 (+1,000)
        targetPrice: 58_000, // TARGET_HIT
        updatedAtMs: 1_000,
      },
      {
        symbol: 'ADA',
        entryPrice: 0.8,
        quantity: 1_000, // invested 800 -> current 600 (-200)
        stopLossPrice: 0.65, // STOP_HIT
        updatedAtMs: 1_000,
      },
      {
        symbol: 'SOL',
        quantity: 2, // no entryPrice -> contributes to currentValueUsd (300) without skewing P&L
        updatedAtMs: 1_000,
      },
      {
        symbol: 'ETH', // missing price -> skipped safely
        entryPrice: 2_000,
        quantity: 1,
        updatedAtMs: 1_000,
      },
      {
        symbol: 'XRP', // invalid non-positive price -> metrics === null -> skipped safely
        entryPrice: 0.5,
        quantity: 100,
        updatedAtMs: 1_000,
      },
      {
        symbol: 'LINK', // watch-only with valid price, no quantity -> currentValueUsd === null
        updatedAtMs: 1_000,
      },
    ];

    const summary = summarizeCryptoPortfolio(entries, {
      BTC: 60_000,
      ADA: 0.6,
      SOL: 150,
      XRP: 0,
      LINK: 18,
    });

    expect(summary.trackedCount).toBe(6);
    expect(summary.positionedCount).toBe(2);
    expect(summary.totalInvestedUsd).toBeCloseTo(5_800, 6);
    expect(summary.totalCurrentValueUsd).toBeCloseTo(6_900, 6);
    expect(summary.totalPnlUsd).toBeCloseTo(800, 6);
    expect(summary.totalPnlPct).toBeCloseTo(800 / 5_800, 6);
    expect(summary.triggeredAlertsCount).toBe(2);

    const emptySummary = summarizeCryptoPortfolio([], {});
    expect(emptySummary.totalPnlPct).toBeNull();
    expect(emptySummary.trackedCount).toBe(0);
  });
});
