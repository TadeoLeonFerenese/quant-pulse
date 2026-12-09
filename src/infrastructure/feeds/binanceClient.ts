import { z } from 'zod';
import type { BinanceKlineInterval, OhlcCandle } from '@/domain/charts/types';
import {
  normalizeCryptoSymbol,
  toBinanceUsdtPair,
  type CryptoMarketSnapshot,
} from '@/domain/crypto/types';
import type { FetchResult, HttpFetcherPort } from '@/domain/integrity/ports';

const BINANCE_FAPI_BASE = 'https://fapi.binance.com/fapi/v1';
const BINANCE_SPOT_BASE = 'https://api.binance.com/api/v3';

const finiteNumberString = z.string().transform((raw, ctx): number => {
  const value = Number(raw);
  if (!Number.isFinite(value)) {
    ctx.addIssue({ code: 'custom', message: `Expected finite numeric string, got "${raw}"` });
    return z.NEVER;
  }
  return value;
});

const positiveNumberString = finiteNumberString.refine((n) => n > 0, {
  error: 'Expected positive number',
});

const premiumIndexSchema = z.object({
  symbol: z.string(),
  markPrice: positiveNumberString,
  lastFundingRate: finiteNumberString,
  time: z.number().int().positive(),
});

const openInterestSchema = z.object({
  symbol: z.string(),
  openInterest: positiveNumberString,
  time: z.number().int().positive(),
});

const nonNegativeNumberString = finiteNumberString.refine((n) => n >= 0, {
  error: 'Expected non-negative number',
});

function formatBinanceTimestampLabel(timestampMs: number, intraday: boolean): string {
  const dt = new Date(timestampMs);
  const dd = String(dt.getUTCDate()).padStart(2, '0');
  const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
  if (!intraday) {
    return `${dd}/${mm}`;
  }
  const hh = String(dt.getUTCHours()).padStart(2, '0');
  const min = String(dt.getUTCMinutes()).padStart(2, '0');
  return `${dd}/${mm} ${hh}:${min}`;
}

function createKlinesCandlesSchema(intraday: boolean) {
  return z
    .array(
      z.tuple([
        z.number().int().nonnegative(),
        positiveNumberString,
        positiveNumberString,
        positiveNumberString,
        positiveNumberString,
        nonNegativeNumberString,
        z.number(),
        z.string(),
        z.number(),
        z.string(),
        z.string(),
        z.string(),
      ]),
    )
    .transform((rows): readonly OhlcCandle[] =>
      rows.map((row) => ({
        timestampMs: row[0],
        dateLabel: formatBinanceTimestampLabel(row[0], intraday),
        open: row[1],
        high: row[2],
        low: row[3],
        close: row[4],
        volume: row[5],
      })),
    );
}

const dailyKlinesSchema = createKlinesCandlesSchema(false);
const intradayKlinesSchema = createKlinesCandlesSchema(true);

const DEFAULT_KLINE_LIMIT = 48;

export async function fetchBinanceKlines(
  rawSymbol: string,
  interval: BinanceKlineInterval,
  fetcher: HttpFetcherPort,
  options: { readonly limit?: number; readonly timeoutMs?: number } = {},
): Promise<FetchResult<readonly OhlcCandle[]>> {
  const symbol = normalizeCryptoSymbol(rawSymbol);
  const pair = toBinanceUsdtPair(symbol);
  const limit = Math.max(10, Math.min(120, Math.round(options.limit ?? DEFAULT_KLINE_LIMIT)));
  const intraday = interval === '1h' || interval === '4h';

  return fetcher.fetchJson(
    `${BINANCE_SPOT_BASE}/klines?symbol=${pair}&interval=${interval}&limit=${String(limit)}`,
    intraday ? intradayKlinesSchema : dailyKlinesSchema,
    options.timeoutMs,
  );
}

export async function fetchBinanceCryptoSnapshot(
  rawSymbol: string,
  fetcher: HttpFetcherPort,
  options: { readonly previousOpenInterest?: number; readonly timeoutMs?: number } = {},
): Promise<FetchResult<CryptoMarketSnapshot>> {
  const symbol = normalizeCryptoSymbol(rawSymbol);
  const pair = toBinanceUsdtPair(symbol);

  const [premiumRes, oiRes, klinesRes] = await Promise.all([
    fetcher.fetchJson(
      `${BINANCE_FAPI_BASE}/premiumIndex?symbol=${pair}`,
      premiumIndexSchema,
      options.timeoutMs,
    ),
    fetcher.fetchJson(
      `${BINANCE_FAPI_BASE}/openInterest?symbol=${pair}`,
      openInterestSchema,
      options.timeoutMs,
    ),
    fetcher.fetchJson(
      `${BINANCE_SPOT_BASE}/klines?symbol=${pair}&interval=1d&limit=31`,
      dailyKlinesSchema,
      options.timeoutMs,
    ),
  ]);

  if (!klinesRes.ok) {
    if (!premiumRes.ok) {
      return premiumRes;
    }
    return klinesRes;
  }

  const dailyCandles = klinesRes.data;
  const dailyCloses = dailyCandles.map((candle) => candle.close);

  // Spot-only fallback when Binance Futures (fapi) rejects a valid Spot pair with HTTP 400/404
  if (!premiumRes.ok || !oiRes.ok) {
    const futuresHttpUnsupported =
      (!premiumRes.ok && premiumRes.code === 'HTTP_ERROR') ||
      (!oiRes.ok && oiRes.code === 'HTTP_ERROR');

    if (futuresHttpUnsupported && dailyCloses.length > 0) {
      const latestSpotClose = dailyCloses[dailyCloses.length - 1];
      if (
        latestSpotClose !== undefined &&
        Number.isFinite(latestSpotClose) &&
        latestSpotClose > 0
      ) {
        return {
          ok: true,
          data: {
            symbol,
            pair,
            markPrice: latestSpotClose,
            fundingRate: 0,
            openInterest: 0,
            openInterestChangePct: 0,
            dailyCloses,
            dailyCandles,
            capturedAtMs: Date.now(),
          },
        };
      }
    }

    if (!premiumRes.ok) {
      return premiumRes;
    }
    if (!oiRes.ok) {
      return oiRes;
    }
  }

  const prevOi = options.previousOpenInterest;
  const openInterestChangePct =
    prevOi !== undefined && Number.isFinite(prevOi) && prevOi > 0
      ? (oiRes.data.openInterest - prevOi) / prevOi
      : 0;

  return {
    ok: true,
    data: {
      symbol,
      pair,
      markPrice: premiumRes.data.markPrice,
      fundingRate: premiumRes.data.lastFundingRate,
      openInterest: oiRes.data.openInterest,
      openInterestChangePct,
      dailyCloses,
      dailyCandles,
      capturedAtMs: Math.max(premiumRes.data.time, oiRes.data.time),
    },
  };
}
