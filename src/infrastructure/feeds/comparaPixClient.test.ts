import { describe, expect, it, vi } from 'vitest';
import { createSafeFetcher } from '@/infrastructure/http/safeFetch';
import { COMPARA_PIX_API_URL, fetchComparaPixQuotes } from './comparaPixClient';

describe('fetchComparaPixQuotes', () => {
  it('points to strict HTTPS ComparaPix public endpoint without API keys', () => {
    expect(COMPARA_PIX_API_URL).toBe('https://api.comparapix.ar/quotes');
  });

  it('parses the live ComparaPix quotes[] structure, ignores stale entries, preserves non-PIX flag, and sanitizes URLs strictly to https://', async () => {
    const livePayload = {
      fiwind: {
        quotes: [
          { symbol: 'BRLUSDT', buy: 0.184633, sell: 0.174673, spread: 0.0099 },
          { symbol: 'BRLARS', buy: 322.18, sell: 301.31, spread: 20.87 },
        ],
        logo: 'https://images.compara.ar/fiwind.png',
        url: 'https://www.fiwind.io/?ref=comparapix',
        isPix: true,
        updatedAt: '2026-11-30T12:50:01.918Z',
        stale: false,
      },
      takenos: {
        quotes: [{ symbol: 'BRLUSD', buy: 0.1859, sell: 0.1859 }],
        logo: 'https://images.compara.ar/takenos.png',
        url: 'https://takenos.go.link/?adj_t=1ptq1hru',
        isPix: true,
        stale: false,
      },
      'banco-icbc': {
        quotes: [{ symbol: 'BRLUSD', buy: 0.1865 }],
        logo: 'https://images.compara.ar/banco-icbc.svg',
        url: 'https://www.icbc.com.ar/',
        name: 'ICBC',
        isPix: true,
        stale: false,
      },
      'mercado-pago': {
        quotes: [{ symbol: 'BRLARS', buy: 323.93 }],
        logo: 'javascript:alert(1)',
        url: 'http://insecure.test/pay',
        isPix: true,
        stale: false,
      },
      wayni: {
        quotes: [{ symbol: 'BRLARS', buy: 300.0 }],
        url: 'https://pix.waynimovil.ar/',
        isPix: true,
        stale: true,
      },
      'real-tarjeta': {
        quotes: [{ symbol: 'BRLARS', buy: 391.3 }],
        url: 'https://www.dolarito.ar/cotizacion/real-hoy',
        isPix: false,
        stale: false,
      },
    };

    const fetchSpy = vi
      .fn<typeof fetch>()
      .mockResolvedValue(new Response(JSON.stringify(livePayload), { status: 200 }));

    const result = await fetchComparaPixQuotes(createSafeFetcher(fetchSpy));

    expect(fetchSpy).toHaveBeenCalledTimes(1);
    const [calledUrl, calledInit] = fetchSpy.mock.calls[0] ?? [];
    expect(calledUrl).toBe('https://api.comparapix.ar/quotes');
    expect(calledInit?.headers).toEqual({ Accept: 'application/json' });

    expect(result.ok).toBe(true);
    if (!result.ok) return;

    const bySlug = new Map(result.data.map((entry) => [entry.slug, entry]));

    expect(bySlug.get('fiwind')).toEqual({
      slug: 'fiwind',
      displayName: 'Fiwind',
      isPix: true,
      brlArs: 322.18,
      brlUsd: null,
      brlUsdt: 0.184633,
      url: 'https://www.fiwind.io/?ref=comparapix',
      logoUrl: 'https://images.compara.ar/fiwind.png',
    });

    expect(bySlug.get('takenos')).toEqual({
      slug: 'takenos',
      displayName: 'Takenos',
      isPix: true,
      brlArs: null,
      brlUsd: 0.1859,
      brlUsdt: null,
      url: 'https://takenos.go.link/?adj_t=1ptq1hru',
      logoUrl: 'https://images.compara.ar/takenos.png',
    });

    expect(bySlug.get('banco-icbc')?.displayName).toBe('ICBC');
    expect(bySlug.get('banco-icbc')?.brlUsd).toBe(0.1865);
    expect(bySlug.get('banco-icbc')?.brlUsdt).toBeNull();

    expect(bySlug.get('mercado-pago')).toEqual({
      slug: 'mercado-pago',
      displayName: 'Mercado Pago',
      isPix: true,
      brlArs: 323.93,
      brlUsd: null,
      brlUsdt: null,
      url: null,
      logoUrl: null,
    });

    // Stale provider rates are excluded fail-closed
    expect(bySlug.get('wayni')?.brlArs).toBeNull();
    expect(bySlug.get('wayni')?.brlUsd).toBeNull();
    expect(bySlug.get('wayni')?.brlUsdt).toBeNull();
    expect(bySlug.get('real-tarjeta')?.isPix).toBe(false);
  });

  it('also supports flat legacy BRLARS/BRLUSD/BRLUSDT fields as fallback', async () => {
    const legacyPayload = {
      'astro-pay': {
        isPix: true,
        BRLARS: 315.5,
        BRLUSD: 0.184,
        BRLUSDT: 0.182,
        url: 'https://astropay.com',
      },
    };

    const fetchSpy = vi
      .fn<typeof fetch>()
      .mockResolvedValue(new Response(JSON.stringify(legacyPayload), { status: 200 }));

    const result = await fetchComparaPixQuotes(createSafeFetcher(fetchSpy));
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    expect(result.data[0]).toEqual({
      slug: 'astro-pay',
      displayName: 'Astro Pay',
      isPix: true,
      brlArs: 315.5,
      brlUsd: 0.184,
      brlUsdt: 0.182,
      url: 'https://astropay.com',
      logoUrl: null,
    });
  });

  it('rejects empty payloads, stale-only payloads, or dictionaries with zero valid isPix positive entries as INVALID_PAYLOAD', async () => {
    const badPayloads: readonly unknown[] = [
      {},
      [],
      {
        non_pix: { isPix: false, quotes: [{ symbol: 'BRLARS', buy: 215.0 }] },
      },
      {
        stale_only: { isPix: true, stale: true, quotes: [{ symbol: 'BRLARS', buy: 310.0 }] },
      },
      {
        zero_pix: {
          isPix: true,
          quotes: [
            { symbol: 'BRLARS', buy: 0 },
            { symbol: 'BRLUSDT', buy: -1 },
          ],
        },
        null_pix: { isPix: true, quotes: [] },
      },
    ];

    for (const bad of badPayloads) {
      const fetchSpy = vi
        .fn<typeof fetch>()
        .mockResolvedValue(new Response(JSON.stringify(bad), { status: 200 }));

      const result = await fetchComparaPixQuotes(createSafeFetcher(fetchSpy));
      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.code).toBe('INVALID_PAYLOAD');
      }
    }
  });
});
