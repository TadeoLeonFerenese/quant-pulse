import { describe, expect, it, vi } from 'vitest';
import { createSafeFetcher } from '@/infrastructure/http/safeFetch';
import { fetchBinanceCryptoSnapshot, fetchBinanceKlines } from './binanceClient';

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

describe('fetchBinanceCryptoSnapshot', () => {
  it('fetches and parses ADAUSDT public premiumIndex, openInterest, and daily klines without API keys', async () => {
    const fetchSpy = vi.fn<typeof fetch>((input) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;

      if (url.includes('/fapi/v1/premiumIndex?symbol=ADAUSDT')) {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              symbol: 'ADAUSDT',
              markPrice: '0.6250',
              lastFundingRate: '0.00015',
              nextFundingTime: 1_700_028_800_000,
              time: 1_700_000_000_000,
            }),
            { status: 200 },
          ),
        );
      }
      if (url.includes('/fapi/v1/openInterest?symbol=ADAUSDT')) {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              symbol: 'ADAUSDT',
              openInterest: '245000000.5',
              time: 1_700_000_000_000,
            }),
            { status: 200 },
          ),
        );
      }
      if (url.includes('/api/v3/klines?symbol=ADAUSDT')) {
        const klines = Array.from({ length: 25 }, (_, i) =>
          makeKline((0.58 + i * 0.002).toFixed(4), i),
        );
        return Promise.resolve(new Response(JSON.stringify(klines), { status: 200 }));
      }
      return Promise.resolve(new Response('Not found', { status: 404 }));
    });

    const result = await fetchBinanceCryptoSnapshot('ada', createSafeFetcher(fetchSpy));

    expect(result.ok).toBe(true);
    if (!result.ok) return;

    expect(result.data.symbol).toBe('ADA');
    expect(result.data.pair).toBe('ADAUSDT');
    expect(result.data.markPrice).toBe(0.625);
    expect(result.data.fundingRate).toBe(0.00015);
    expect(result.data.openInterest).toBe(245_000_000.5);
    expect(result.data.dailyCloses).toHaveLength(25);
    expect(result.data.dailyCloses[0]).toBe(0.58);
    expect(result.data.dailyCandles).toHaveLength(25);
    expect(result.data.dailyCandles?.[0]).toMatchObject({
      open: 0.58,
      high: 0.58,
      low: 0.58,
      close: 0.58,
      volume: 1000,
    });
  });

  it('rejects malformed string numbers as INVALID_PAYLOAD and propagates upstream errors cleanly', async () => {
    const badNumberFetch = vi.fn<typeof fetch>(() =>
      Promise.resolve(
        new Response(
          JSON.stringify({
            symbol: 'ADAUSDT',
            markPrice: 'NaN',
            lastFundingRate: '0.0001',
            nextFundingTime: 1_700_028_800_000,
            time: 1_700_000_000_000,
          }),
          { status: 200 },
        ),
      ),
    );

    const badRes = await fetchBinanceCryptoSnapshot('ADA', createSafeFetcher(badNumberFetch));
    expect(badRes.ok).toBe(false);
    if (!badRes.ok) {
      expect(badRes.code).toBe('INVALID_PAYLOAD');
    }

    const downFetch = vi.fn<typeof fetch>(() => Promise.reject(new TypeError('Offline')));
    const downRes = await fetchBinanceCryptoSnapshot('BTC', createSafeFetcher(downFetch));
    expect(downRes.ok).toBe(false);
    if (!downRes.ok) {
      expect(downRes.code).toBe('NETWORK_ERROR');
    }
  });

  it('falls back cleanly to Spot klines when a Binance Spot pair has no Perpetual Futures contract', async () => {
    const spotOnlyFetch = vi.fn<typeof fetch>((input) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
      if (url.includes('/fapi/v1/')) {
        return Promise.resolve(
          new Response('{"code":-1121,"msg":"Invalid symbol."}', { status: 400 }),
        );
      }
      if (url.includes('/api/v3/klines?symbol=NEXO')) {
        const klines = Array.from({ length: 25 }, (_, i) =>
          makeKline((1.1 + i * 0.01).toFixed(4), i),
        );
        return Promise.resolve(new Response(JSON.stringify(klines), { status: 200 }));
      }
      return Promise.resolve(new Response('Not found', { status: 404 }));
    });

    const result = await fetchBinanceCryptoSnapshot('NEXO', createSafeFetcher(spotOnlyFetch));
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data.symbol).toBe('NEXO');
      expect(result.data.markPrice).toBeCloseTo(1.34, 4);
      expect(result.data.openInterest).toBe(0);
      expect(result.data.dailyCloses).toHaveLength(25);
      expect(result.data.dailyCandles).toHaveLength(25);
    }
  });

  it('fetches on-demand OHLCV klines for requested timeframe (1h, 4h, 1d, 1w)', async () => {
    const fetchSpy = vi.fn<typeof fetch>((input) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
      expect(url).toContain('/api/v3/klines?symbol=BTCUSDT&interval=4h&limit=48');
      const klines = [
        [
          1_700_000_000_000,
          '90000.00',
          '91500.00',
          '89500.00',
          '91000.00',
          '1250.5',
          1_700_014_400_000,
          '1000',
          100,
          '600',
          '500',
          '0',
        ],
        [
          1_700_014_400_000,
          '91000.00',
          '92000.00',
          '90200.00',
          '90500.00',
          '980.25',
          1_700_028_800_000,
          '1000',
          90,
          '500',
          '400',
          '0',
        ],
      ];
      return Promise.resolve(new Response(JSON.stringify(klines), { status: 200 }));
    });

    const res = await fetchBinanceKlines('btc', '4h', createSafeFetcher(fetchSpy), { limit: 48 });
    expect(res.ok).toBe(true);
    if (!res.ok) return;

    expect(res.data).toHaveLength(2);
    expect(res.data[0]).toMatchObject({
      timestampMs: 1_700_000_000_000,
      open: 90_000,
      high: 91_500,
      low: 89_500,
      close: 91_000,
      volume: 1250.5,
    });
    expect(res.data[1]).toMatchObject({
      open: 91_000,
      high: 92_000,
      low: 90_200,
      close: 90_500,
      volume: 980.25,
    });
  });
});
