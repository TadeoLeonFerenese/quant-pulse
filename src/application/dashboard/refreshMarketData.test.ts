import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  selectCanRecommendSource,
  selectGlobalIntegritySummary,
  useIntegrityStore,
} from '@/application/stores/useIntegrityStore';
import { useCryptoStore } from '@/application/stores/useCryptoStore';
import { useInvestmentsStore } from '@/application/stores/useInvestmentsStore';
import { useMacroStore } from '@/application/stores/useMacroStore';
import { usePixStore } from '@/application/stores/usePixStore';
import { InMemorySnapshotCache } from '@/infrastructure/cache/inMemoryCache';
import { createSafeFetcher } from '@/infrastructure/http/safeFetch';
import {
  CRYPTO_REFRESH_CONCURRENCY,
  cryptoSourceId,
  MACRO_SOURCE_ID,
  PIX_SOURCE_ID,
  refreshAllMarketData,
  refreshCryptoFearGreed,
  refreshCryptoSymbol,
  refreshMacroFeed,
  refreshPixFeed,
} from './refreshMarketData';

const validDolarApiPayload = [
  {
    moneda: 'USD',
    casa: 'bolsa',
    nombre: 'Bolsa',
    compra: 1180,
    venta: 1200,
    fechaActualizacion: '2026-11-26T15:00:00.000Z',
  },
  {
    moneda: 'USD',
    casa: 'contadoconliqui',
    nombre: 'CCL',
    compra: 1200,
    venta: 1220,
    fechaActualizacion: '2026-11-26T15:00:00.000Z',
  },
  {
    moneda: 'USD',
    casa: 'blue',
    nombre: 'Blue',
    compra: 1240,
    venta: 1260,
    fechaActualizacion: '2026-11-26T15:00:00.000Z',
  },
  {
    moneda: 'USD',
    casa: 'cripto',
    nombre: 'Cripto',
    compra: 1215,
    venta: 1236,
    fechaActualizacion: '2026-11-26T15:00:00.000Z',
  },
];

const validComparaPixPayload = {
  fiwind: {
    isPix: true,
    BRLARS: 215.4,
    BRLUSDT: 0.188,
    url: 'https://fiwind.io',
  },
  belo: {
    isPix: true,
    BRLARS: 218.0,
    BRLUSDT: 0.191,
    url: 'https://belo.app',
  },
};

const makeKline = (close: string, idx: number) => [
  1_700_000_000_000 + idx * 86_400_000,
  close,
  close,
  close,
  close,
  '1000',
  1_700_000_000_000 + (idx + 1) * 86_400_000,
  '1000',
  10,
  '500',
  '500',
  '0',
];

function makeMockFetch(
  options: {
    readonly failPix?: boolean;
    readonly dolarMepAsk?: number;
    readonly oiBySymbol?: Readonly<Record<string, number>>;
  } = {},
): typeof fetch {
  return vi.fn<typeof fetch>((input) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;

    if (url.startsWith('https://dolarapi.com/v1/dolares')) {
      const payload = validDolarApiPayload.map((row) =>
        row.casa === 'bolsa' && options.dolarMepAsk !== undefined
          ? { ...row, compra: options.dolarMepAsk - 10, venta: options.dolarMepAsk }
          : row,
      );
      return Promise.resolve(new Response(JSON.stringify(payload), { status: 200 }));
    }

    if (url.startsWith('https://api.comparapix.ar/quotes')) {
      if (options.failPix) {
        return Promise.reject(new TypeError('CORS failed'));
      }
      return Promise.resolve(new Response(JSON.stringify(validComparaPixPayload), { status: 200 }));
    }

    if (url.includes('/fapi/v1/premiumIndex?symbol=')) {
      const symbol = new URL(url).searchParams.get('symbol') ?? 'BTCUSDT';
      const price = symbol === 'ADAUSDT' ? '0.62' : '50000';
      return Promise.resolve(
        new Response(
          JSON.stringify({
            symbol,
            markPrice: price,
            lastFundingRate: '0.0001',
            time: 1_700_000_000_000,
          }),
          { status: 200 },
        ),
      );
    }

    if (url.includes('/fapi/v1/openInterest?symbol=')) {
      const symbol = new URL(url).searchParams.get('symbol') ?? 'BTCUSDT';
      const base = symbol.replace(/USDT$/, '');
      const oi = options.oiBySymbol?.[base] ?? 100_000;
      return Promise.resolve(
        new Response(
          JSON.stringify({
            symbol,
            openInterest: String(oi),
            time: 1_700_000_000_000,
          }),
          { status: 200 },
        ),
      );
    }

    if (url.includes('/api/v3/klines?symbol=')) {
      const klines = Array.from({ length: 25 }, (_, i) =>
        makeKline((0.55 + i * 0.005).toFixed(4), i),
      );
      return Promise.resolve(new Response(JSON.stringify(klines), { status: 200 }));
    }

    if (url === 'https://api.argentinadatos.com/v1/finanzas/tasas/plazoFijo') {
      return Promise.resolve(
        new Response(JSON.stringify([{ entidad: 'Banco VOII', tnaClientes: 42 }]), { status: 200 }),
      );
    }

    if (url === 'https://data912.com/live/arg_cedears') {
      return Promise.resolve(
        new Response(
          JSON.stringify([
            { symbol: 'NVDA', px_bid: 18480, px_ask: 18520, c: 18500, pct_change: -2.2 },
            { symbol: 'SONY', px_bid: 11980, px_ask: 12020, c: 12000, pct_change: 1.4 },
          ]),
          { status: 200 },
        ),
      );
    }

    if (url === 'https://data912.com/live/arg_bonds') {
      return Promise.resolve(
        new Response(
          JSON.stringify([
            { symbol: 'AL30', px_bid: 84900, px_ask: 85100, c: 85000, pct_change: 0.4 },
          ]),
          { status: 200 },
        ),
      );
    }

    return Promise.resolve(new Response('Not found', { status: 404 }));
  });
}

describe('refreshMarketData orchestrator', () => {
  beforeEach(() => {
    useIntegrityStore.getState().reset();
    useMacroStore.getState().reset();
    useInvestmentsStore.getState().reset();
    useCryptoStore.getState().reset();
    usePixStore.getState().reset();
  });

  it('refreshes DolarApi, all watchlist Crypto symbols, and ComparaPix in parallel and unlocks all FRESH domains', async () => {
    // Keep watchlist compact for test focus (BTC, ADA)
    useCryptoStore.setState({ watchlist: ['BTC', 'ADA'], snapshots: {} });
    const cache = new InMemorySnapshotCache();
    const fetcher = createSafeFetcher(makeMockFetch());

    await refreshAllMarketData({
      fetcher,
      cache,
      now: () => 10_000,
    });

    const integrity = useIntegrityStore.getState();
    expect(selectCanRecommendSource(integrity, MACRO_SOURCE_ID)).toBe(true);
    expect(selectCanRecommendSource(integrity, PIX_SOURCE_ID)).toBe(true);
    expect(selectCanRecommendSource(integrity, cryptoSourceId('BTC'))).toBe(true);
    expect(selectCanRecommendSource(integrity, cryptoSourceId('ADA'))).toBe(true);
    expect(selectGlobalIntegritySummary(integrity).status).toBe('FRESH');

    // Macro quotes & gap samples appended
    expect(useMacroStore.getState().quotes?.MEP.ask).toBe(1200);
    expect(useMacroStore.getState().blueGapHistory).toHaveLength(1);
    expect(useMacroStore.getState().blueGapHistory[0]).toBeCloseTo((1260 - 1200) / 1200, 8);
    expect(useMacroStore.getState().criptoGapHistory[0]).toBeCloseTo((1236 - 1200) / 1200, 8);

    // Crypto snapshots saved
    expect(useCryptoStore.getState().snapshots.ADA?.markPrice).toBe(0.62);
    expect(useCryptoStore.getState().snapshots.BTC?.markPrice).toBe(50000);

    // PIX providers saved
    expect(usePixStore.getState().providers).toHaveLength(2);
  });

  it('isolates ComparaPix failure to PIX while keeping FRESH Macro & Crypto active and surfacing degraded global summary', async () => {
    useCryptoStore.setState({ watchlist: ['ADA'], snapshots: {} });
    const cache = new InMemorySnapshotCache();
    const fetcher = createSafeFetcher(makeMockFetch({ failPix: true }));

    await refreshAllMarketData({
      fetcher,
      cache,
      now: () => 20_000,
    });

    const integrity = useIntegrityStore.getState();
    expect(selectCanRecommendSource(integrity, MACRO_SOURCE_ID)).toBe(true);
    expect(selectCanRecommendSource(integrity, cryptoSourceId('ADA'))).toBe(true);
    expect(selectCanRecommendSource(integrity, PIX_SOURCE_ID)).toBe(false);

    const summary = selectGlobalIntegritySummary(integrity);
    expect(summary.status).toBe('OFFLINE_EMPTY');
    expect(summary.degradedSourceIds).toEqual([PIX_SOURCE_ID]);
  });

  it('rejects >4σ flash outlier on Macro, preserves prior cached quotes, and skips appending poisoned gap sample', async () => {
    const cache = new InMemorySnapshotCache();

    // Seed 6 baseline ticks (~1200 ± 2) over 6 seconds
    const prices = [1198, 1202, 1199, 1201, 1198, 1202];
    for (let i = 0; i < prices.length; i += 1) {
      const price = prices[i] ?? 1200;
      await refreshMacroFeed({
        fetcher: createSafeFetcher(makeMockFetch({ dolarMepAsk: price })),
        cache,
        now: () => 1_000 + i * 1_000,
      });
    }
    expect(useMacroStore.getState().blueGapHistory).toHaveLength(6);

    // Flash spike to 1800 within 300ms -> >4σ flash outlier
    const outcome = await refreshMacroFeed({
      fetcher: createSafeFetcher(makeMockFetch({ dolarMepAsk: 1800 })),
      cache,
      now: () => 6_300,
    });

    expect(outcome.state.status).toBe('ANOMALY_BLOCKED');
    expect(selectCanRecommendSource(useIntegrityStore.getState(), MACRO_SOURCE_ID)).toBe(false);
    // Prior cached quote (1202) preserved, poisoned sample NOT appended
    expect(useMacroStore.getState().quotes?.MEP.ask).toBe(1202);
    expect(useMacroStore.getState().blueGapHistory).toHaveLength(6);
  });

  it('computes openInterestChangePct delta across consecutive refreshCryptoSymbol calls and falls back to cache on outage', async () => {
    const cache = new InMemorySnapshotCache();

    await refreshCryptoSymbol('avax', {
      fetcher: createSafeFetcher(makeMockFetch({ oiBySymbol: { AVAX: 100_000 } })),
      cache,
      now: () => 30_000,
    });
    expect(useCryptoStore.getState().snapshots.AVAX?.openInterestChangePct).toBe(0);

    await refreshCryptoSymbol('AVAX', {
      fetcher: createSafeFetcher(makeMockFetch({ oiBySymbol: { AVAX: 115_000 } })),
      cache,
      now: () => 35_000,
    });
    expect(useCryptoStore.getState().snapshots.AVAX?.openInterestChangePct).toBeCloseTo(0.15, 6);

    // Now simulate PIX cache fallback on outage
    await refreshPixFeed({
      fetcher: createSafeFetcher(makeMockFetch()),
      cache,
      now: () => 40_000,
    });
    expect(usePixStore.getState().providers).toHaveLength(2);

    const pixFallback = await refreshPixFeed({
      fetcher: createSafeFetcher(makeMockFetch({ failPix: true })),
      cache,
      now: () => 45_000,
    });
    expect(pixFallback.state.status).toBe('OFFLINE_FALLBACK');
    expect(selectCanRecommendSource(useIntegrityStore.getState(), PIX_SOURCE_ID)).toBe(false);
    expect(usePixStore.getState().providers).toHaveLength(2);
  });

  it('refreshes Fear & Greed index with cache fallback on outage without blocking core integrity', async () => {
    const cache = new InMemorySnapshotCache();
    const fngFetch = vi.fn<typeof fetch>(() =>
      Promise.resolve(
        new Response(
          JSON.stringify({
            data: [
              { value: '24', timestamp: '1765324800' },
              { value: '30', timestamp: '1765238400' },
            ],
          }),
          { status: 200 },
        ),
      ),
    );

    const live = await refreshCryptoFearGreed({
      fetcher: createSafeFetcher(fngFetch),
      cache,
      now: () => 50_000,
    });

    expect(live?.current.value).toBe(24);
    expect(live?.isCachedFallback).toBeUndefined();
    expect(useCryptoStore.getState().fearGreed?.current.zone).toBe('EXTREME_FEAR');

    // Outage falls back to cached snapshot cleanly
    const failedFetch = vi.fn<typeof fetch>(() => Promise.reject(new TypeError('offline')));
    const fallback = await refreshCryptoFearGreed({
      fetcher: createSafeFetcher(failedFetch),
      cache,
      now: () => 60_000,
    });
    expect(fallback?.current.value).toBe(24);
    expect(fallback?.isCachedFallback).toBe(true);
    expect(useCryptoStore.getState().fearGreed?.isCachedFallback).toBe(true);
  });

  it('bounds concurrent crypto symbol refreshes to prevent browser connection-queue timeouts', async () => {
    const symbols = ['BTC', 'ETH', 'ADA', 'SOL', 'BNB', 'XRP', 'LINK', 'DOGE', 'SUI', 'DOT'];
    useCryptoStore.setState({ watchlist: symbols, snapshots: {} });

    const inFlightSymbols = new Set<string>();
    let peakConcurrentSymbols = 0;

    const baseFetch = makeMockFetch();
    const trackingFetch = vi.fn<typeof fetch>(async (input, init) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
      if (url.includes('/fapi/v1/premiumIndex?symbol=')) {
        const pair = new URL(url).searchParams.get('symbol') ?? '';
        inFlightSymbols.add(pair);
        if (inFlightSymbols.size > peakConcurrentSymbols) {
          peakConcurrentSymbols = inFlightSymbols.size;
        }
        await new Promise((resolve) => setTimeout(resolve, 10));
        inFlightSymbols.delete(pair);
      }
      return baseFetch(input, init);
    });

    await refreshAllMarketData({
      fetcher: createSafeFetcher(trackingFetch),
      cache: new InMemorySnapshotCache(),
      now: () => 70_000,
    });

    expect(peakConcurrentSymbols).toBeGreaterThan(0);
    expect(peakConcurrentSymbols).toBeLessThanOrEqual(CRYPTO_REFRESH_CONCURRENCY);
    for (const sym of symbols) {
      expect(useCryptoStore.getState().snapshots[sym]).toBeDefined();
    }
  });

  it('retries once on a transient TIMEOUT for a crypto symbol and falls back to cache if timeout persists', async () => {
    const cache = new InMemorySnapshotCache();
    const baseFetch = makeMockFetch();

    // Prime cache with a valid SOL snapshot
    await refreshCryptoSymbol('SOL', {
      fetcher: createSafeFetcher(baseFetch),
      cache,
      now: () => 80_000,
    });

    // Simulate 1 transient TIMEOUT followed by immediate success
    let premiumAttempts = 0;
    const flakyFetch = vi.fn<typeof fetch>((input, init) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
      if (url.includes('/fapi/v1/premiumIndex?symbol=SOLUSDT')) {
        premiumAttempts += 1;
        if (premiumAttempts === 1) {
          const err = new Error('Timed out');
          err.name = 'AbortError';
          return Promise.reject(err);
        }
      }
      return baseFetch(input, init);
    });

    const recovered = await refreshCryptoSymbol('SOL', {
      fetcher: createSafeFetcher(flakyFetch),
      cache,
      now: () => 85_000,
    });
    expect(recovered.state.status).toBe('FRESH');
    expect(premiumAttempts).toBe(2);

    // Persistent TIMEOUT (both attempts fail) still enforces fail-closed cache fallback
    const alwaysTimeoutFetch = vi.fn<typeof fetch>(() => {
      const err = new Error('Timed out');
      err.name = 'AbortError';
      return Promise.reject(err);
    });
    const degraded = await refreshCryptoSymbol('SOL', {
      fetcher: createSafeFetcher(alwaysTimeoutFetch),
      cache,
      now: () => 90_000,
    });
    expect(degraded.state.status).toBe('OFFLINE_FALLBACK');
    expect(selectCanRecommendSource(useIntegrityStore.getState(), cryptoSourceId('SOL'))).toBe(
      false,
    );
  });
});
