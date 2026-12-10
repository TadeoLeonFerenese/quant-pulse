export type FearGreedZone = 'EXTREME_FEAR' | 'FEAR' | 'NEUTRAL' | 'GREED' | 'EXTREME_GREED';

export interface FearGreedPoint {
  readonly value: number;
  readonly zone: FearGreedZone;
  readonly timestampMs: number;
}

export interface CryptoFearGreedSnapshot {
  readonly current: FearGreedPoint;
  readonly previousDay: FearGreedPoint | null;
  readonly lastWeek: FearGreedPoint | null;
  readonly lastMonth: FearGreedPoint | null;
  readonly history: readonly FearGreedPoint[];
  readonly capturedAtMs: number;
  readonly isCachedFallback?: boolean;
}

export function clampFearGreedValue(value: number): number {
  if (!Number.isFinite(value)) {
    return 50;
  }
  return Math.max(0, Math.min(100, Math.round(value)));
}

export function classifyFearGreedZone(rawValue: number): FearGreedZone {
  const value = clampFearGreedValue(rawValue);
  if (value <= 24) return 'EXTREME_FEAR';
  if (value <= 44) return 'FEAR';
  if (value <= 54) return 'NEUTRAL';
  if (value <= 74) return 'GREED';
  return 'EXTREME_GREED';
}

export function computeFearGreedDelta(
  currentValue: number,
  reference: FearGreedPoint | null,
): number | null {
  if (reference === null || !Number.isFinite(currentValue) || !Number.isFinite(reference.value)) {
    return null;
  }
  return Math.round(currentValue - reference.value);
}

export function buildFearGreedSnapshot(
  points: readonly FearGreedPoint[],
  capturedAtMs: number,
): CryptoFearGreedSnapshot | null {
  const clean = points
    .filter((point) => Number.isFinite(point.value) && Number.isFinite(point.timestampMs))
    .map((point) => {
      const value = clampFearGreedValue(point.value);
      return {
        value,
        zone: classifyFearGreedZone(value),
        timestampMs: point.timestampMs,
      };
    })
    .sort((a, b) => b.timestampMs - a.timestampMs);

  const current = clean[0];
  if (current === undefined) {
    return null;
  }

  return {
    current,
    previousDay: clean[1] ?? null,
    lastWeek: clean[7] ?? null,
    lastMonth: clean[29] ?? null,
    history: clean.slice(0, 30),
    capturedAtMs,
  };
}
