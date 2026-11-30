import { z } from 'zod';
import type { FetchResult, HttpFetcherPort } from '@/domain/integrity/ports';
import type { PixProviderQuote } from '@/domain/pix/types';

export const COMPARA_PIX_API_URL = 'https://api.comparapix.ar/quotes';

function sanitizeHttpsUrl(raw: string | null | undefined): string | null {
  if (typeof raw !== 'string') {
    return null;
  }
  const trimmed = raw.trim();
  if (trimmed.length === 0) {
    return null;
  }
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' ? trimmed : null;
  } catch {
    return null;
  }
}

function normalizePositiveRate(raw: number | null | undefined): number | null {
  if (typeof raw !== 'number' || !Number.isFinite(raw) || raw <= 0) {
    return null;
  }
  return raw;
}

export function formatPixSlugName(slug: string): string {
  const formatted = slug
    .trim()
    .split(/[-_\s]+/)
    .filter((token) => token.length > 0)
    .map((token) => `${token.charAt(0).toUpperCase()}${token.slice(1).toLowerCase()}`)
    .join(' ');
  return formatted.length > 0 ? formatted : slug;
}

const rawQuoteItemSchema = z.object({
  symbol: z.string(),
  buy: z.number().nullable().optional(),
  sell: z.number().nullable().optional(),
});

const rawComparaPixEntrySchema = z.object({
  isPix: z.boolean().optional(),
  stale: z.boolean().optional(),
  quotes: z.array(rawQuoteItemSchema).optional(),
  BRLARS: z.number().nullable().optional(),
  BRLUSD: z.number().nullable().optional(),
  BRLUSDT: z.number().nullable().optional(),
  url: z.string().nullable().optional(),
  logo: z.string().nullable().optional(),
  name: z.string().nullable().optional(),
});

function extractRateFromEntry(
  raw: z.infer<typeof rawComparaPixEntrySchema>,
  symbol: 'BRLARS' | 'BRLUSD' | 'BRLUSDT',
): number | null {
  if (raw.stale === true) {
    return null;
  }

  if (raw.quotes !== undefined) {
    const matched = raw.quotes.find((item) => item.symbol.toUpperCase() === symbol);
    if (matched !== undefined) {
      return normalizePositiveRate(matched.buy);
    }
  }

  const legacyValue =
    symbol === 'BRLARS' ? raw.BRLARS : symbol === 'BRLUSD' ? raw.BRLUSD : raw.BRLUSDT;
  return normalizePositiveRate(legacyValue);
}

export const comparaPixQuotesSchema = z
  .record(z.string(), rawComparaPixEntrySchema)
  .transform((entries, ctx): readonly PixProviderQuote[] => {
    const quotes: PixProviderQuote[] = [];
    let validPixCount = 0;

    for (const [slug, raw] of Object.entries(entries)) {
      const isPix = raw.isPix === true;
      const brlArs = extractRateFromEntry(raw, 'BRLARS');
      const brlUsd = extractRateFromEntry(raw, 'BRLUSD');
      const brlUsdt = extractRateFromEntry(raw, 'BRLUSDT');

      if (isPix && (brlArs !== null || brlUsd !== null || brlUsdt !== null)) {
        validPixCount += 1;
      }

      const rawName = typeof raw.name === 'string' ? raw.name.trim() : '';
      const displayName = rawName.length > 0 ? rawName : formatPixSlugName(slug);

      quotes.push({
        slug,
        displayName,
        isPix,
        brlArs,
        brlUsd,
        brlUsdt,
        url: sanitizeHttpsUrl(raw.url),
        logoUrl: sanitizeHttpsUrl(raw.logo),
      });
    }

    if (validPixCount === 0) {
      ctx.addIssue({
        code: 'custom',
        message: 'ComparaPix payload contains zero valid PIX quotes',
      });
      return z.NEVER;
    }

    return quotes;
  });

export function fetchComparaPixQuotes(
  fetcher: HttpFetcherPort,
  timeoutMs?: number,
): Promise<FetchResult<readonly PixProviderQuote[]>> {
  return fetcher.fetchJson(COMPARA_PIX_API_URL, comparaPixQuotesSchema, timeoutMs);
}
