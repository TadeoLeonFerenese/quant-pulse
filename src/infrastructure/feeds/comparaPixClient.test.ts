import { describe, expect, it, vi } from 'vitest';
import { createSafeFetcher } from '@/infrastructure/http/safeFetch';
import { COMPARA_PIX_API_URL, fetchComparaPixQuotes } from './comparaPixClient';

describe('fetchComparaPixQuotes', () => {
  it('points to strict HTTPS ComparaPix public endpoint without API keys', () => {
    expect(COMPARA_PIX_API_URL).toBe('https://api.comparapix.ar/quotes');
  });

  it('parses valid dictionary defensively, formats slug names, handles null/missing fields, and sanitizes URLs strictly to https://', async () => {
    const payload = {
      fiwind: {
        isPix: true,
        BRLARS: 215.4,
        BRLUSDT: null,
        url: 'https://fiwind.io',
        logo: 'https://comparapix.ar/logos/fiwind.png',
      },
      mercado_pago: {
        isPix: true,
        BRLARS: 221.8,
        BRLUSDT: 0.192,
        url: 'http://insecure.test/pay',
        logo: 'javascript:alert(1)',
      },
      'astro-pay': {
        isPix: true,
        BRLUSDT: 0.189,
        url: 'javascript:alert(1)',
      },
      named_wallet: {
        isPix: true,
        name: 'Belo App',
        BRLARS: 218.0,
        BRLUSDT: 0.19,
        url: 'https://belo.app',
      },
      non_pix_wallet: {
        isPix: false,
        BRLARS: 190.0,
        url: 'https://ignored.example',
      },
    };

    const fetchSpy = vi
      .fn<typeof fetch>()
      .mockResolvedValue(new Response(JSON.stringify(payload), { status: 200 }));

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
      brlArs: 215.4,
      brlUsdt: null,
      url: 'https://fiwind.io',
      logoUrl: 'https://comparapix.ar/logos/fiwind.png',
    });

    expect(bySlug.get('mercado_pago')).toEqual({
      slug: 'mercado_pago',
      displayName: 'Mercado Pago',
      isPix: true,
      brlArs: 221.8,
      brlUsdt: 0.192,
      url: null,
      logoUrl: null,
    });

    expect(bySlug.get('astro-pay')).toEqual({
      slug: 'astro-pay',
      displayName: 'Astro Pay',
      isPix: true,
      brlArs: null,
      brlUsdt: 0.189,
      url: null,
      logoUrl: null,
    });

    expect(bySlug.get('named_wallet')?.displayName).toBe('Belo App');
    expect(bySlug.get('non_pix_wallet')?.isPix).toBe(false);
  });

  it('rejects empty payloads, non-object payloads, or dictionaries with zero valid isPix positive entries as INVALID_PAYLOAD', async () => {
    const badPayloads: readonly unknown[] = [
      {},
      [],
      {
        non_pix: { isPix: false, BRLARS: 215.0, url: 'https://ok.test' },
      },
      {
        zero_pix: { isPix: true, BRLARS: 0, BRLUSDT: -1, url: 'https://ok.test' },
        null_pix: { isPix: true, BRLARS: null, BRLUSDT: null },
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
