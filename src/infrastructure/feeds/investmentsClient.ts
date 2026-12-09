import { z } from 'zod';
import type { OhlcCandle } from '@/domain/charts/types';
import type {
  InvestmentsMarketSnapshot,
  MarketAssetQuote,
  PlazoFijoRateEntry,
} from '@/domain/investments/types';
import type { FetchResult, HttpFetcherPort } from '@/domain/integrity/ports';
import type { MarketAssetKind } from '@/domain/math/investments';

export const ARGENTINADATOS_PLAZO_FIJO_URL =
  'https://api.argentinadatos.com/v1/finanzas/tasas/plazoFijo';
export const DATA912_CEDEARS_URL = 'https://data912.com/live/arg_cedears';
export const DATA912_STOCKS_URL = 'https://data912.com/live/arg_stocks';
export const DATA912_BONDS_URL = 'https://data912.com/live/arg_bonds';
export const DATA912_NOTES_URL = 'https://data912.com/live/arg_notes';
export const DATA912_HISTORICAL_BASE_URL = 'https://data912.com/historical';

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

const rawPlazoFijoSchema = z.object({
  entidad: z.string(),
  tnaClientes: z.number().nullable().optional(),
  tnaNoClientes: z.number().nullable().optional(),
  enlace: z.string().nullable().optional(),
});

export const plazoFijoRatesSchema = z
  .array(rawPlazoFijoSchema)
  .transform((rows): readonly PlazoFijoRateEntry[] => {
    const entries: PlazoFijoRateEntry[] = [];

    for (const row of rows) {
      const entity = row.entidad.trim();
      const tna = row.tnaClientes;
      if (entity.length === 0 || typeof tna !== 'number' || !Number.isFinite(tna) || tna <= 0) {
        continue;
      }
      const tnaNonClients =
        typeof row.tnaNoClientes === 'number' &&
        Number.isFinite(row.tnaNoClientes) &&
        row.tnaNoClientes > 0
          ? row.tnaNoClientes
          : null;

      entries.push({
        entity,
        tnaClients: tna,
        tnaNonClients,
        url: sanitizeHttpsUrl(row.enlace),
      });
    }

    entries.sort((a, b) => b.tnaClients - a.tnaClients);
    return entries;
  });

const rawData912QuoteSchema = z.object({
  symbol: z.string(),
  c: z.number().nullable().optional(),
  px_bid: z.number().nullable().optional(),
  px_ask: z.number().nullable().optional(),
  pct_change: z.number().nullable().optional(),
});

function createData912QuotesSchema(kind: MarketAssetKind) {
  return z.array(rawData912QuoteSchema).transform((rows): readonly MarketAssetQuote[] => {
    const quotes: MarketAssetQuote[] = [];

    for (const row of rows) {
      const symbol = row.symbol.trim().toUpperCase();
      const price = row.c;
      if (
        symbol.length === 0 ||
        typeof price !== 'number' ||
        !Number.isFinite(price) ||
        price <= 0
      ) {
        continue;
      }

      const bid =
        typeof row.px_bid === 'number' && Number.isFinite(row.px_bid) && row.px_bid > 0
          ? row.px_bid
          : null;
      const ask =
        typeof row.px_ask === 'number' && Number.isFinite(row.px_ask) && row.px_ask > 0
          ? row.px_ask
          : null;
      const pctChange =
        typeof row.pct_change === 'number' && Number.isFinite(row.pct_change)
          ? row.pct_change
          : null;

      quotes.push({
        symbol,
        kind,
        price,
        bid,
        ask,
        pctChange,
      });
    }

    return quotes;
  });
}

const data912CedearsSchema = createData912QuotesSchema('CEDEAR');
const data912StocksSchema = createData912QuotesSchema('ACCION');
const data912BondsSchema = createData912QuotesSchema('BONO');
const data912NotesSchema = createData912QuotesSchema('LECAP');

export async function fetchInvestmentsSnapshot(
  fetcher: HttpFetcherPort,
  options: { readonly timeoutMs?: number; readonly now?: () => number } = {},
): Promise<FetchResult<InvestmentsMarketSnapshot>> {
  const [pfRes, cedearsRes, stocksRes, bondsRes, notesRes] = await Promise.all([
    fetcher.fetchJson(ARGENTINADATOS_PLAZO_FIJO_URL, plazoFijoRatesSchema, options.timeoutMs),
    fetcher.fetchJson(DATA912_CEDEARS_URL, data912CedearsSchema, options.timeoutMs),
    fetcher.fetchJson(DATA912_STOCKS_URL, data912StocksSchema, options.timeoutMs),
    fetcher.fetchJson(DATA912_BONDS_URL, data912BondsSchema, options.timeoutMs),
    fetcher.fetchJson(DATA912_NOTES_URL, data912NotesSchema, options.timeoutMs),
  ]);

  const plazoFijoRates = pfRes.ok ? pfRes.data : [];
  const cedears = cedearsRes.ok ? cedearsRes.data : [];
  const stocks = stocksRes.ok ? stocksRes.data : [];
  const bonds = bondsRes.ok ? bondsRes.data : [];
  const notes = notesRes.ok ? notesRes.data : [];

  if (
    plazoFijoRates.length === 0 &&
    cedears.length === 0 &&
    stocks.length === 0 &&
    bonds.length === 0 &&
    notes.length === 0
  ) {
    if (!pfRes.ok) return pfRes;
    if (!cedearsRes.ok) return cedearsRes;
    if (!stocksRes.ok) return stocksRes;
    if (!bondsRes.ok) return bondsRes;
    if (!notesRes.ok) return notesRes;
    return {
      ok: false,
      code: 'INVALID_PAYLOAD',
      message: 'No valid investment quotes available across ArgentinaDatos/Data912',
    };
  }

  return {
    ok: true,
    data: {
      plazoFijoRates,
      cedears,
      stocks,
      bonds,
      notes,
      capturedAtMs: (options.now ?? Date.now)(),
    },
  };
}

const ISO_DATE_RE = /^(\d{4})-(\d{2})-(\d{2})/;

function parseIsoDayUtc(
  raw: string,
): { readonly timestampMs: number; readonly dateLabel: string } | null {
  const match = ISO_DATE_RE.exec(raw.trim());
  if (match === null) {
    return null;
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) {
    return null;
  }
  const timestampMs = Date.UTC(year, month - 1, day);
  if (!Number.isFinite(timestampMs)) {
    return null;
  }
  return {
    timestampMs,
    dateLabel: `${String(day).padStart(2, '0')}/${String(month).padStart(2, '0')}`,
  };
}

const rawData912HistoricalRowSchema = z.object({
  date: z.string(),
  o: z.number().nullable().optional(),
  h: z.number().nullable().optional(),
  l: z.number().nullable().optional(),
  c: z.number().nullable().optional(),
  v: z.number().nullable().optional(),
});

const data912HistoricalSchema = z
  .array(rawData912HistoricalRowSchema)
  .transform((rows): readonly OhlcCandle[] => {
    const candles: OhlcCandle[] = [];

    for (const row of rows) {
      const parsedDate = parseIsoDayUtc(row.date);
      const close = row.c;
      if (
        parsedDate === null ||
        typeof close !== 'number' ||
        !Number.isFinite(close) ||
        close <= 0
      ) {
        continue;
      }

      const open = typeof row.o === 'number' && Number.isFinite(row.o) && row.o > 0 ? row.o : close;
      const rawHigh =
        typeof row.h === 'number' && Number.isFinite(row.h) && row.h > 0 ? row.h : close;
      const rawLow =
        typeof row.l === 'number' && Number.isFinite(row.l) && row.l > 0 ? row.l : close;
      const high = Math.max(rawHigh, open, close);
      const low = Math.min(rawLow, open, close);
      const volume =
        typeof row.v === 'number' && Number.isFinite(row.v) && row.v >= 0 ? row.v : null;

      candles.push({
        timestampMs: parsedDate.timestampMs,
        dateLabel: parsedDate.dateLabel,
        open,
        high,
        low,
        close,
        volume,
      });
    }

    candles.sort((a, b) => a.timestampMs - b.timestampMs);
    return candles;
  });

const HISTORICAL_SEGMENT_BY_KIND: Readonly<Record<MarketAssetKind, string | null>> = {
  CEDEAR: 'cedears',
  ACCION: 'stocks',
  BONO: 'bonds',
  LECAP: null,
};

export function buildData912HistoricalUrl(kind: MarketAssetKind, rawSymbol: string): string | null {
  const segment = HISTORICAL_SEGMENT_BY_KIND[kind];
  const symbol = rawSymbol.trim().toUpperCase();
  if (segment === null || symbol.length === 0) {
    return null;
  }
  return `${DATA912_HISTORICAL_BASE_URL}/${segment}/${encodeURIComponent(symbol)}`;
}

export async function fetchInvestmentHistory(
  kind: MarketAssetKind,
  rawSymbol: string,
  fetcher: HttpFetcherPort,
  options: { readonly timeoutMs?: number } = {},
): Promise<FetchResult<readonly OhlcCandle[]>> {
  const url = buildData912HistoricalUrl(kind, rawSymbol);
  if (url === null) {
    return {
      ok: false,
      code: 'INVALID_PAYLOAD',
      message: `Data912 no provee histórico para ${kind}`,
    };
  }
  return fetcher.fetchJson(url, data912HistoricalSchema, options.timeoutMs);
}
