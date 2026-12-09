import { describe, expect, it, vi } from 'vitest';
import { createSafeFetcher } from '@/infrastructure/http/safeFetch';
import {
  ARGENTINADATOS_PLAZO_FIJO_URL,
  buildData912HistoricalUrl,
  DATA912_BONDS_URL,
  DATA912_CEDEARS_URL,
  DATA912_NOTES_URL,
  DATA912_STOCKS_URL,
  fetchInvestmentHistory,
  fetchInvestmentsSnapshot,
} from './investmentsClient';

describe('fetchInvestmentsSnapshot', () => {
  it('points to strict HTTPS ArgentinaDatos and Data912 public endpoints without API keys', () => {
    expect(ARGENTINADATOS_PLAZO_FIJO_URL).toBe(
      'https://api.argentinadatos.com/v1/finanzas/tasas/plazoFijo',
    );
    expect(DATA912_CEDEARS_URL).toBe('https://data912.com/live/arg_cedears');
    expect(DATA912_STOCKS_URL).toBe('https://data912.com/live/arg_stocks');
    expect(DATA912_BONDS_URL).toBe('https://data912.com/live/arg_bonds');
    expect(DATA912_NOTES_URL).toBe('https://data912.com/live/arg_notes');
  });

  it('parses Plazo Fijo rates sorted descending, CEDEARs (NVDA, SONY), and Bonds (AL30, GD30) sanitizing unsafe URLs', async () => {
    const fetchSpy = vi.fn<typeof fetch>((input) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
      if (url === ARGENTINADATOS_PLAZO_FIJO_URL) {
        return Promise.resolve(
          new Response(
            JSON.stringify([
              {
                entidad: 'Banco Macro',
                tnaClientes: 35.5,
                tnaNoClientes: 32.0,
                enlace: 'https://macro.com.ar',
              },
              {
                entidad: 'Banco VOII',
                tnaClientes: 42.0,
                tnaNoClientes: 42.0,
                enlace: 'http://insecure.voii.test',
              },
              {
                entidad: 'Invalido',
                tnaClientes: -5,
              },
            ]),
            { status: 200 },
          ),
        );
      }
      if (url === DATA912_CEDEARS_URL) {
        return Promise.resolve(
          new Response(
            JSON.stringify([
              { symbol: 'NVDA', px_bid: 18480, px_ask: 18520, c: 18500, pct_change: -2.4 },
              { symbol: 'SONY', px_bid: 11980, px_ask: 12020, c: 12000, pct_change: 1.5 },
              { symbol: 'ZERO', px_bid: 0, px_ask: 0, c: 0, pct_change: 0 },
            ]),
            { status: 200 },
          ),
        );
      }
      if (url === DATA912_BONDS_URL) {
        return Promise.resolve(
          new Response(
            JSON.stringify([
              { symbol: 'AL30', px_bid: 84900, px_ask: 85100, c: 85000, pct_change: 0.7 },
              { symbol: 'GD30', px_bid: 88000, px_ask: 88400, c: 88200, pct_change: -0.4 },
            ]),
            { status: 200 },
          ),
        );
      }
      if (url === DATA912_STOCKS_URL) {
        return Promise.resolve(
          new Response(
            JSON.stringify([
              { symbol: 'YPFD', px_bid: 37900, px_ask: 38100, c: 38000, pct_change: 1.9 },
            ]),
            { status: 200 },
          ),
        );
      }
      if (url === DATA912_NOTES_URL) {
        return Promise.resolve(
          new Response(
            JSON.stringify([
              { symbol: 'S31E5', px_bid: 120.5, px_ask: 121.0, c: 120.8, pct_change: 0.2 },
            ]),
            { status: 200 },
          ),
        );
      }
      return Promise.resolve(new Response('Not found', { status: 404 }));
    });

    const result = await fetchInvestmentsSnapshot(createSafeFetcher(fetchSpy), {
      now: () => 1_700_000_000_000,
    });

    expect(result.ok).toBe(true);
    if (!result.ok) return;

    expect(result.data.plazoFijoRates[0]).toEqual({
      entity: 'Banco VOII',
      tnaClients: 42.0,
      tnaNonClients: 42.0,
      url: null,
    });
    expect(result.data.plazoFijoRates[1]?.entity).toBe('Banco Macro');
    expect(result.data.plazoFijoRates[1]?.url).toBe('https://macro.com.ar');
    expect(result.data.plazoFijoRates).toHaveLength(2);

    expect(result.data.cedears.map((c) => c.symbol)).toEqual(['NVDA', 'SONY']);
    expect(result.data.stocks.map((s) => s.symbol)).toEqual(['YPFD']);
    expect(result.data.bonds.map((b) => b.symbol)).toEqual(['AL30', 'GD30']);
    expect(result.data.notes.map((n) => n.symbol)).toEqual(['S31E5']);
    expect(result.data.capturedAtMs).toBe(1_700_000_000_000);
  });

  it('degrades gracefully when one sub-feed fails as long as another succeeds, and fails when all three fail', async () => {
    const partialFetch = vi.fn<typeof fetch>((input) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
      if (url === ARGENTINADATOS_PLAZO_FIJO_URL) {
        return Promise.resolve(
          new Response(JSON.stringify([{ entidad: 'Nación', tnaClientes: 37 }]), { status: 200 }),
        );
      }
      return Promise.reject(new TypeError('Network failure'));
    });

    const partialResult = await fetchInvestmentsSnapshot(createSafeFetcher(partialFetch));
    expect(partialResult.ok).toBe(true);
    if (partialResult.ok) {
      expect(partialResult.data.plazoFijoRates).toHaveLength(1);
      expect(partialResult.data.cedears).toHaveLength(0);
    }

    const totalFailFetch = vi.fn<typeof fetch>(() =>
      Promise.reject(new TypeError('All feeds offline')),
    );
    const failResult = await fetchInvestmentsSnapshot(createSafeFetcher(totalFailFetch));
    expect(failResult.ok).toBe(false);
    if (!failResult.ok) {
      expect(failResult.code).toBe('NETWORK_ERROR');
    }
  });

  it('maps CEDEAR, ACCION, BONO to strict HTTPS Data912 historical endpoints and returns null for LECAP', () => {
    expect(buildData912HistoricalUrl('CEDEAR', 'nvda')).toBe(
      'https://data912.com/historical/cedears/NVDA',
    );
    expect(buildData912HistoricalUrl('ACCION', 'ypfd')).toBe(
      'https://data912.com/historical/stocks/YPFD',
    );
    expect(buildData912HistoricalUrl('BONO', 'al30')).toBe(
      'https://data912.com/historical/bonds/AL30',
    );
    expect(buildData912HistoricalUrl('LECAP', 'S31E5')).toBeNull();
  });

  it('fetches and parses Data912 historical OHLCV candles sorted ascending, filtering malformed rows', async () => {
    const fetchSpy = vi.fn<typeof fetch>((input) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
      expect(url).toBe('https://data912.com/historical/cedears/NVDA');
      return Promise.resolve(
        new Response(
          JSON.stringify([
            { date: '2026-12-08', o: 18400, h: 18700, l: 18300, c: 18500, v: 95000 },
            { date: '2026-12-05', o: 18000, h: 18450, l: 17900, c: 18350, v: 82000 },
            { date: '2026-12-04', o: 0, h: 0, l: 0, c: 0, v: 0 },
            { date: 'invalid-date', o: 100, h: 110, l: 90, c: 105, v: 10 },
          ]),
          { status: 200 },
        ),
      );
    });

    const result = await fetchInvestmentHistory('CEDEAR', 'nvda', createSafeFetcher(fetchSpy));
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    expect(result.data).toHaveLength(2);
    expect(result.data[0]).toMatchObject({
      dateLabel: '05/12',
      open: 18000,
      high: 18450,
      low: 17900,
      close: 18350,
      volume: 82000,
    });
    expect(result.data[1]).toMatchObject({
      dateLabel: '08/12',
      open: 18400,
      high: 18700,
      low: 18300,
      close: 18500,
      volume: 95000,
    });
  });

  it('returns INVALID_PAYLOAD without calling fetch when kind has no historical endpoint (LECAP)', async () => {
    const fetchSpy = vi.fn<typeof fetch>();
    const result = await fetchInvestmentHistory('LECAP', 'S31E5', createSafeFetcher(fetchSpy));

    expect(fetchSpy).not.toHaveBeenCalled();
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.code).toBe('INVALID_PAYLOAD');
    }
  });
});
