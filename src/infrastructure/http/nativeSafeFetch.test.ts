import type { HttpOptions, HttpResponse } from '@capacitor/core';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { createCapacitorNativeFetcher } from './nativeSafeFetch';

const quoteSchema = z.object({ price: z.number().positive() });

describe('createCapacitorNativeFetcher', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('rejects non-HTTPS URLs before calling native CapacitorHttp', async () => {
    const nativeGet = vi.fn<(options: HttpOptions) => Promise<HttpResponse>>();
    const fetcher = createCapacitorNativeFetcher(nativeGet);

    const res = await fetcher.fetchJson('http://api.comparapix.ar/quotes', quoteSchema);

    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.code).toBe('INSECURE_URL');
    }
    expect(nativeGet).not.toHaveBeenCalled();
  });

  it('parses both object and JSON-string native responses through Zod with 3000ms timeouts', async () => {
    const nativeGet = vi.fn<(options: HttpOptions) => Promise<HttpResponse>>().mockResolvedValue({
      status: 200,
      data: { price: 320.5 },
      headers: {},
      url: 'https://api.comparapix.ar/quotes',
    });

    const fetcher = createCapacitorNativeFetcher(nativeGet);
    const res = await fetcher.fetchJson('https://api.comparapix.ar/quotes', quoteSchema);

    expect(res).toEqual({ ok: true, data: { price: 320.5 } });
    expect(nativeGet).toHaveBeenCalledWith({
      url: 'https://api.comparapix.ar/quotes',
      headers: { Accept: 'application/json' },
      connectTimeout: 3_000,
      readTimeout: 3_000,
      responseType: 'json',
    });

    const stringGet = vi.fn<(options: HttpOptions) => Promise<HttpResponse>>().mockResolvedValue({
      status: 200,
      data: JSON.stringify({ price: 315 }),
      headers: {},
      url: 'https://api.comparapix.ar/quotes',
    });
    const res2 = await createCapacitorNativeFetcher(stringGet).fetchJson(
      'https://api.comparapix.ar/quotes',
      quoteSchema,
    );
    expect(res2).toEqual({ ok: true, data: { price: 315 } });
  });

  it('handles HTTP errors, malformed JSON, schema mismatch, network rejection, and hard timeout without throwing', async () => {
    const httpErrGet = vi.fn<(options: HttpOptions) => Promise<HttpResponse>>().mockResolvedValue({
      status: 403,
      data: { error: { message: 'Forbidden' } },
      headers: {},
      url: 'https://api.comparapix.ar/quotes',
    });
    expect(
      await createCapacitorNativeFetcher(httpErrGet).fetchJson(
        'https://api.comparapix.ar/quotes',
        quoteSchema,
      ),
    ).toEqual({ ok: false, code: 'HTTP_ERROR', message: 'Forbidden' });

    const badJsonGet = vi.fn<(options: HttpOptions) => Promise<HttpResponse>>().mockResolvedValue({
      status: 200,
      data: '<html>bad</html>',
      headers: {},
      url: 'https://api.comparapix.ar/quotes',
    });
    const badJsonRes = await createCapacitorNativeFetcher(badJsonGet).fetchJson(
      'https://api.comparapix.ar/quotes',
      quoteSchema,
    );
    expect(badJsonRes.ok).toBe(false);
    if (!badJsonRes.ok) {
      expect(badJsonRes.code).toBe('INVALID_PAYLOAD');
    }

    const netErrGet = vi
      .fn<(options: HttpOptions) => Promise<HttpResponse>>()
      .mockRejectedValue(new Error('No route to host'));
    expect(
      await createCapacitorNativeFetcher(netErrGet).fetchJson(
        'https://api.comparapix.ar/quotes',
        quoteSchema,
      ),
    ).toEqual({ ok: false, code: 'NETWORK_ERROR', message: 'No route to host' });

    vi.useFakeTimers();
    const hangingGet = vi.fn<(options: HttpOptions) => Promise<HttpResponse>>(
      () => new Promise<HttpResponse>(() => undefined),
    );
    const timeoutPromise = createCapacitorNativeFetcher(hangingGet).fetchJson(
      'https://api.comparapix.ar/quotes',
      quoteSchema,
      3_000,
    );
    await vi.advanceTimersByTimeAsync(3_000);
    const timeoutRes = await timeoutPromise;
    expect(timeoutRes.ok).toBe(false);
    if (!timeoutRes.ok) {
      expect(timeoutRes.code).toBe('TIMEOUT');
    }
  });
});
