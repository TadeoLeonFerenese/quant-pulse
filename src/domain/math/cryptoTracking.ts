export interface CryptoTrackingEntry {
  readonly symbol: string;
  readonly entryPrice?: number;
  readonly quantity?: number;
  readonly targetPrice?: number;
  readonly stopLossPrice?: number;
  readonly note?: string;
  readonly updatedAtMs: number;
}

export type TrackingAlertStatus =
  'NONE' | 'TARGET_HIT' | 'STOP_HIT' | 'APPROACHING_TARGET' | 'APPROACHING_STOP';

export interface CryptoPositionMetrics {
  readonly symbol: string;
  readonly currentPrice: number;
  readonly entryPrice: number | null;
  readonly quantity: number | null;
  readonly investedUsd: number | null;
  readonly currentValueUsd: number | null;
  readonly pnlUsd: number | null;
  readonly pnlPct: number | null;
  readonly targetPrice: number | null;
  readonly distanceToTargetPct: number | null;
  readonly stopLossPrice: number | null;
  readonly distanceToStopPct: number | null;
  readonly rangeProgressPct: number | null;
  readonly alertStatus: TrackingAlertStatus;
}

export interface CryptoPortfolioSummary {
  readonly trackedCount: number;
  readonly positionedCount: number;
  readonly totalInvestedUsd: number;
  readonly totalCurrentValueUsd: number;
  readonly totalPnlUsd: number;
  readonly totalPnlPct: number | null;
  readonly triggeredAlertsCount: number;
}

const APPROACHING_THRESHOLD = 0.05;

function sanitizePositive(value: number | undefined): number | null {
  if (value === undefined || !Number.isFinite(value) || value <= 0) {
    return null;
  }
  return value;
}

export function evaluateCryptoTracking(
  entry: CryptoTrackingEntry,
  currentPrice: number,
): CryptoPositionMetrics | null {
  if (!Number.isFinite(currentPrice) || currentPrice <= 0) {
    return null;
  }

  const entryPrice = sanitizePositive(entry.entryPrice);
  const quantity = sanitizePositive(entry.quantity);
  const targetPrice = sanitizePositive(entry.targetPrice);
  const stopLossPrice = sanitizePositive(entry.stopLossPrice);

  const investedUsd = entryPrice !== null && quantity !== null ? entryPrice * quantity : null;
  const currentValueUsd = quantity !== null ? currentPrice * quantity : null;
  const pnlUsd =
    investedUsd !== null && currentValueUsd !== null ? currentValueUsd - investedUsd : null;
  const pnlPct = entryPrice !== null ? (currentPrice - entryPrice) / entryPrice : null;

  const distanceToTargetPct =
    targetPrice !== null ? (targetPrice - currentPrice) / currentPrice : null;
  const distanceToStopPct =
    stopLossPrice !== null ? (currentPrice - stopLossPrice) / currentPrice : null;

  let alertStatus: TrackingAlertStatus = 'NONE';
  if (stopLossPrice !== null && currentPrice <= stopLossPrice) {
    alertStatus = 'STOP_HIT';
  } else if (targetPrice !== null && currentPrice >= targetPrice) {
    alertStatus = 'TARGET_HIT';
  } else if (distanceToStopPct !== null && distanceToStopPct <= APPROACHING_THRESHOLD) {
    alertStatus = 'APPROACHING_STOP';
  } else if (distanceToTargetPct !== null && distanceToTargetPct <= APPROACHING_THRESHOLD) {
    alertStatus = 'APPROACHING_TARGET';
  }

  const rangeProgressPct =
    stopLossPrice !== null && targetPrice !== null && targetPrice > stopLossPrice
      ? Math.max(0, Math.min(1, (currentPrice - stopLossPrice) / (targetPrice - stopLossPrice)))
      : null;

  return {
    symbol: entry.symbol,
    currentPrice,
    entryPrice,
    quantity,
    investedUsd,
    currentValueUsd,
    pnlUsd,
    pnlPct,
    targetPrice,
    distanceToTargetPct,
    stopLossPrice,
    distanceToStopPct,
    rangeProgressPct,
    alertStatus,
  };
}

export function summarizeCryptoPortfolio(
  entries: readonly CryptoTrackingEntry[],
  pricesBySymbol: Readonly<Record<string, number>>,
): CryptoPortfolioSummary {
  let positionedCount = 0;
  let totalInvestedUsd = 0;
  let totalCurrentValueUsd = 0;
  let positionedCurrentUsd = 0;
  let triggeredAlertsCount = 0;

  for (const entry of entries) {
    const price = pricesBySymbol[entry.symbol];
    if (price === undefined) {
      continue;
    }

    const metrics = evaluateCryptoTracking(entry, price);
    if (metrics === null) {
      continue;
    }

    if (metrics.currentValueUsd !== null) {
      totalCurrentValueUsd += metrics.currentValueUsd;
    }

    if (metrics.investedUsd !== null && metrics.currentValueUsd !== null) {
      positionedCount += 1;
      totalInvestedUsd += metrics.investedUsd;
      positionedCurrentUsd += metrics.currentValueUsd;
    }

    if (metrics.alertStatus === 'TARGET_HIT' || metrics.alertStatus === 'STOP_HIT') {
      triggeredAlertsCount += 1;
    }
  }

  const totalPnlUsd = positionedCurrentUsd - totalInvestedUsd;
  const totalPnlPct = totalInvestedUsd > 0 ? totalPnlUsd / totalInvestedUsd : null;

  return {
    trackedCount: entries.length,
    positionedCount,
    totalInvestedUsd,
    totalCurrentValueUsd,
    totalPnlUsd,
    totalPnlPct,
    triggeredAlertsCount,
  };
}
