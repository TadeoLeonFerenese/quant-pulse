import type { BinanceKlineInterval, OhlcCandle } from '@/domain/charts/types';
import type { FetchResult } from '@/domain/integrity/ports';
import type { MarketAssetKind } from '@/domain/math/investments';

const CACHE_TTL_MS = 10 * 60_000;

interface CacheEntry {
  readonly result: FetchResult<readonly OhlcCandle[]>;
  readonly storedAtMs: number;
}

const historyCache = new Map<string, CacheEntry>();
const inFlightRequests = new Map<string, Promise<FetchResult<readonly OhlcCandle[]>>>();

export function investmentHistoryCacheKey(kind: MarketAssetKind, symbol: string): string {
  return `inv:${kind}:${symbol.trim().toUpperCase()}`;
}

export function cryptoCandlesCacheKey(symbol: string, interval: BinanceKlineInterval): string {
  return `crypto:${symbol.trim().toUpperCase()}:${interval}`;
}

export function getCachedChartSeries(key: string): FetchResult<readonly OhlcCandle[]> | null {
  const entry = historyCache.get(key);
  if (entry === undefined) {
    return null;
  }
  if (Date.now() - entry.storedAtMs > CACHE_TTL_MS) {
    historyCache.delete(key);
    return null;
  }
  return entry.result;
}

export function loadChartSeriesCached(
  key: string,
  fetcher: () => Promise<FetchResult<readonly OhlcCandle[]>>,
): Promise<FetchResult<readonly OhlcCandle[]>> {
  const cached = getCachedChartSeries(key);
  if (cached !== null) {
    return Promise.resolve(cached);
  }

  const existing = inFlightRequests.get(key);
  if (existing !== undefined) {
    return existing;
  }

  const promise = fetcher()
    .then((result) => {
      if (result.ok) {
        historyCache.set(key, { result, storedAtMs: Date.now() });
      }
      return result;
    })
    .finally(() => {
      inFlightRequests.delete(key);
    });

  inFlightRequests.set(key, promise);
  return promise;
}

export function clearChartHistoryCache(): void {
  historyCache.clear();
  inFlightRequests.clear();
}
