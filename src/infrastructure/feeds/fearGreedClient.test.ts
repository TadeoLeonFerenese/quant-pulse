import { describe, expect, it, vi } from 'vitest';
import { createSafeFetcher } from '@/infrastructure/http/safeFetch';
import { fetchCryptoFearGreed } from './fearGreedClient';

describe('fearGreedClient', () => {
  it('parses valid Alternative.me Fear & Greed payload over HTTPS', async () => {
    const baseSec = 1_765_324_800;
    const payload = {
      name: 'Fear and Greed Index',
      data: Array.from({ length: 30 }, (_, idx) => ({
        value: String(20 + idx),
        value_classification: 'Fear',
        timestamp: String(baseSec - idx * 86_400),
      })),
    };

    const fetchMock = vi.fn<typeof fetch>(() =>
      Promise.resolve(new Response(JSON.stringify(payload), { status: 200 })),
    );

    const result = await fetchCryptoFearGreed(createSafeFetcher(fetchMock), {
      now: () => 1_765_400_000_000,
    });

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data.current.value).toBe(20);
      expect(result.data.current.zone).toBe('EXTREME_FEAR');
      expect(result.data.previousDay?.value).toBe(21);
      expect(result.data.lastWeek?.value).toBe(27);
      expect(result.data.lastMonth?.value).toBe(49);
      expect(result.data.capturedAtMs).toBe(1_765_400_000_000);
    }

    expect(fetchMock).toHaveBeenCalledWith(
      'https://api.alternative.me/fng/?limit=30',
      expect.any(Object),
    );
  });

  it('rejects out-of-range values (> 100) or empty arrays via Zod validation', async () => {
    const fetchBadValue = vi.fn<typeof fetch>(() =>
      Promise.resolve(
        new Response(
          JSON.stringify({
            data: [{ value: '150', timestamp: '1765324800' }],
          }),
          { status: 200 },
        ),
      ),
    );

    const badRes = await fetchCryptoFearGreed(createSafeFetcher(fetchBadValue));
    expect(badRes.ok).toBe(false);
    if (!badRes.ok) {
      expect(badRes.code).toBe('INVALID_PAYLOAD');
    }

    const fetchEmpty = vi.fn<typeof fetch>(() =>
      Promise.resolve(new Response(JSON.stringify({ data: [] }), { status: 200 })),
    );
    const emptyRes = await fetchCryptoFearGreed(createSafeFetcher(fetchEmpty));
    expect(emptyRes.ok).toBe(false);
  });

  it('propagates network failures cleanly without throwing', async () => {
    const fetchFail = vi.fn<typeof fetch>(() => Promise.reject(new TypeError('Failed to fetch')));
    const res = await fetchCryptoFearGreed(createSafeFetcher(fetchFail));
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.code).toBe('NETWORK_ERROR');
    }
  });
});
