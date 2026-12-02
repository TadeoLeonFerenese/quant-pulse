import { z } from 'zod';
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
