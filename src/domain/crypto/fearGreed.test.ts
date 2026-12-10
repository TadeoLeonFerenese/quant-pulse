import { describe, expect, it } from 'vitest';
import {
  buildFearGreedSnapshot,
  classifyFearGreedZone,
  computeFearGreedDelta,
  type FearGreedPoint,
} from './fearGreed';

describe('crypto fear & greed domain', () => {
  it('classifies all 5 zones accurately across boundaries 0..100', () => {
    expect(classifyFearGreedZone(0)).toBe('EXTREME_FEAR');
    expect(classifyFearGreedZone(24)).toBe('EXTREME_FEAR');
    expect(classifyFearGreedZone(25)).toBe('FEAR');
    expect(classifyFearGreedZone(44)).toBe('FEAR');
    expect(classifyFearGreedZone(45)).toBe('NEUTRAL');
    expect(classifyFearGreedZone(54)).toBe('NEUTRAL');
    expect(classifyFearGreedZone(55)).toBe('GREED');
    expect(classifyFearGreedZone(74)).toBe('GREED');
    expect(classifyFearGreedZone(75)).toBe('EXTREME_GREED');
    expect(classifyFearGreedZone(100)).toBe('EXTREME_GREED');
  });

  it('clamps out-of-range and non-finite inputs when classifying zones', () => {
    expect(classifyFearGreedZone(-10)).toBe('EXTREME_FEAR');
    expect(classifyFearGreedZone(140)).toBe('EXTREME_GREED');
    expect(classifyFearGreedZone(Number.NaN)).toBe('NEUTRAL');
  });

  it('builds a newest-first snapshot with today, yesterday, 7d, and 30d references', () => {
    const baseMs = Date.UTC(2026, 11, 10);
    const dayMs = 86_400_000;
    // Provide unsorted points to verify deterministic sorting
    const points: FearGreedPoint[] = Array.from({ length: 30 }, (_, idx) => {
      const value = 30 + idx;
      return {
        value,
        zone: classifyFearGreedZone(value),
        timestampMs: baseMs - (29 - idx) * dayMs,
      };
    });

    const snapshot = buildFearGreedSnapshot(points, baseMs + 1_000);
    expect(snapshot).not.toBeNull();
    expect(snapshot?.current.value).toBe(59); // newest (idx=29)
    expect(snapshot?.previousDay?.value).toBe(58); // idx=28
    expect(snapshot?.lastWeek?.value).toBe(52); // idx=22 (7 days back)
    expect(snapshot?.lastMonth?.value).toBe(30); // idx=0 (29 days back)
    expect(snapshot?.history).toHaveLength(30);
    expect(snapshot?.capturedAtMs).toBe(baseMs + 1_000);
  });

  it('returns null when no valid points exist and handles short histories gracefully', () => {
    expect(buildFearGreedSnapshot([], 1_000)).toBeNull();

    const single = buildFearGreedSnapshot(
      [{ value: 22, zone: 'EXTREME_FEAR', timestampMs: 1_700_000_000_000 }],
      1_700_000_005_000,
    );
    expect(single?.current.value).toBe(22);
    expect(single?.previousDay).toBeNull();
    expect(single?.lastWeek).toBeNull();
    expect(single?.lastMonth).toBeNull();
  });

  it('computes signed deltas against historical references', () => {
    const ref: FearGreedPoint = { value: 42, zone: 'FEAR', timestampMs: 1_000 };
    expect(computeFearGreedDelta(50, ref)).toBe(8);
    expect(computeFearGreedDelta(35, ref)).toBe(-7);
    expect(computeFearGreedDelta(50, null)).toBeNull();
  });
});
