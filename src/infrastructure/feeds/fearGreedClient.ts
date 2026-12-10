import { z } from 'zod';
import {
  buildFearGreedSnapshot,
  classifyFearGreedZone,
  type CryptoFearGreedSnapshot,
  type FearGreedPoint,
} from '@/domain/crypto/fearGreed';
import type { FetchResult, HttpFetcherPort } from '@/domain/integrity/ports';

const ALTERNATIVE_ME_FNG_URL = 'https://api.alternative.me/fng/?limit=30';

const fngPointSchema = z.object({
  value: z.string().transform((raw, ctx): number => {
    const parsed = Number(raw);
    if (!Number.isFinite(parsed) || parsed < 0 || parsed > 100) {
      ctx.addIssue({
        code: 'custom',
        message: `Expected Fear & Greed value in 0..100, got "${raw}"`,
      });
      return z.NEVER;
    }
    return Math.round(parsed);
  }),
  timestamp: z.string().transform((raw, ctx): number => {
    const seconds = Number(raw);
    if (!Number.isFinite(seconds) || seconds <= 0) {
      ctx.addIssue({
        code: 'custom',
        message: `Expected positive epoch seconds timestamp, got "${raw}"`,
      });
      return z.NEVER;
    }
    return seconds * 1_000;
  }),
});

const fngResponseSchema = z
  .object({
    data: z.array(fngPointSchema).min(1),
  })
  .transform((payload): readonly FearGreedPoint[] =>
    payload.data.map((entry) => ({
      value: entry.value,
      zone: classifyFearGreedZone(entry.value),
      timestampMs: entry.timestamp,
    })),
  );

export async function fetchCryptoFearGreed(
  fetcher: HttpFetcherPort,
  options: { readonly timeoutMs?: number; readonly now?: () => number } = {},
): Promise<FetchResult<CryptoFearGreedSnapshot>> {
  const result = await fetcher.fetchJson(
    ALTERNATIVE_ME_FNG_URL,
    fngResponseSchema,
    options.timeoutMs,
  );

  if (!result.ok) {
    return result;
  }

  const capturedAtMs = (options.now ?? Date.now)();
  const snapshot = buildFearGreedSnapshot(result.data, capturedAtMs);
  if (snapshot === null) {
    return {
      ok: false,
      code: 'INVALID_PAYLOAD',
      message: 'Fear & Greed response contained no valid data points',
    };
  }

  return { ok: true, data: snapshot };
}
