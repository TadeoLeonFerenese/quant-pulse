import { z } from 'zod';
import type { FetchResult, HttpFetcherPort } from '@/domain/integrity/ports';
import type { DollarKind, FxQuote, FxQuoteMap } from '@/domain/macro/types';
import { calculateSpreadPct } from '@/domain/math/macroArbitrage';

export const DOLAR_API_URL = 'https://dolarapi.com/v1/dolares';
export const ARGENTINADATOS_DOLAR_BOLSA_URL =
  'https://api.argentinadatos.com/v1/cotizaciones/dolares/bolsa';
export const ARGENTINADATOS_DOLAR_BLUE_URL =
  'https://api.argentinadatos.com/v1/cotizaciones/dolares/blue';
export const ARGENTINADATOS_DOLAR_CRIPTO_URL =
  'https://api.argentinadatos.com/v1/cotizaciones/dolares/cripto';

export interface MacroGapHistory {
  readonly blueGaps: readonly number[];
  readonly criptoGaps: readonly number[];
}

const CASA_TO_DOLLAR_KIND: Readonly<Record<string, DollarKind>> = {
  bolsa: 'MEP',
  contadoconliqui: 'CCL',
  blue: 'BLUE',
  cripto: 'CRIPTO',
};

const rawDolarRowSchema = z.object({
  moneda: z.string(),
  casa: z.string(),
  nombre: z.string(),
  compra: z.number().nullable(),
  venta: z.number().nullable(),
  fechaActualizacion: z.string(),
});

export const dolarApiQuotesSchema = z
  .array(rawDolarRowSchema)
  .transform((rows, ctx): FxQuoteMap => {
    const mapped: Partial<Record<DollarKind, FxQuote>> = {};

    for (const row of rows) {
      const kind = CASA_TO_DOLLAR_KIND[row.casa];
      if (kind === undefined) {
        continue;
      }

      if (
        row.compra === null ||
        row.venta === null ||
        !Number.isFinite(row.compra) ||
        !Number.isFinite(row.venta) ||
        row.compra <= 0 ||
        row.venta < row.compra
      ) {
        ctx.addIssue({
          code: 'custom',
          message: `Invalid bid/ask for ${row.casa}`,
        });
        return z.NEVER;
      }

      const updatedAtMs = Date.parse(row.fechaActualizacion);
      if (!Number.isFinite(updatedAtMs)) {
        ctx.addIssue({
          code: 'custom',
          message: `Invalid fechaActualizacion for ${row.casa}`,
        });
        return z.NEVER;
      }

      mapped[kind] = {
        kind,
        bid: row.compra,
        ask: row.venta,
        updatedAtMs,
      };
    }

    if (
      mapped.MEP === undefined ||
      mapped.CCL === undefined ||
      mapped.BLUE === undefined ||
      mapped.CRIPTO === undefined
    ) {
      ctx.addIssue({
        code: 'custom',
        message: 'Missing one or more required dollar quotes (MEP, CCL, BLUE, CRIPTO)',
      });
      return z.NEVER;
    }

    return {
      MEP: mapped.MEP,
      CCL: mapped.CCL,
      BLUE: mapped.BLUE,
      CRIPTO: mapped.CRIPTO,
    };
  });

export function fetchDolarApiQuotes(
  fetcher: HttpFetcherPort,
  timeoutMs?: number,
): Promise<FetchResult<FxQuoteMap>> {
  return fetcher.fetchJson(DOLAR_API_URL, dolarApiQuotesSchema, timeoutMs);
}

const ISO_DAY_RE = /^\d{4}-\d{2}-\d{2}$/;

const historicalDollarRowSchema = z.object({
  fecha: z.string(),
  venta: z.number().nullable().optional(),
});

const historicalDollarByDateSchema = z
  .array(historicalDollarRowSchema)
  .transform((rows): ReadonlyMap<string, number> => {
    const byDate = new Map<string, number>();
    for (const row of rows) {
      const date = row.fecha.trim().slice(0, 10);
      const ask = row.venta;
      if (!ISO_DAY_RE.test(date) || typeof ask !== 'number' || !Number.isFinite(ask) || ask <= 0) {
        continue;
      }
      byDate.set(date, ask);
    }
    return byDate;
  });

function computeAlignedDailyGaps(
  mepByDate: ReadonlyMap<string, number>,
  otherByDate: ReadonlyMap<string, number>,
  maxDays: number,
): readonly number[] {
  const sharedDates: string[] = [];
  for (const date of mepByDate.keys()) {
    if (otherByDate.has(date)) {
      sharedDates.push(date);
    }
  }
  sharedDates.sort();
  const recentDates = sharedDates.length > maxDays ? sharedDates.slice(-maxDays) : sharedDates;

  const gaps: number[] = [];
  for (const date of recentDates) {
    const mepAsk = mepByDate.get(date);
    const otherAsk = otherByDate.get(date);
    if (mepAsk === undefined || otherAsk === undefined) continue;
    const spread = calculateSpreadPct(otherAsk, mepAsk);
    if (spread !== null) {
      gaps.push(spread);
    }
  }
  return gaps;
}

export async function fetchMacroGapHistory(
  fetcher: HttpFetcherPort,
  options: { readonly maxDays?: number; readonly timeoutMs?: number } = {},
): Promise<FetchResult<MacroGapHistory>> {
  const maxDays = Math.max(1, Math.min(180, Math.round(options.maxDays ?? 90)));

  const [mepRes, blueRes, criptoRes] = await Promise.all([
    fetcher.fetchJson(
      ARGENTINADATOS_DOLAR_BOLSA_URL,
      historicalDollarByDateSchema,
      options.timeoutMs,
    ),
    fetcher.fetchJson(
      ARGENTINADATOS_DOLAR_BLUE_URL,
      historicalDollarByDateSchema,
      options.timeoutMs,
    ),
    fetcher.fetchJson(
      ARGENTINADATOS_DOLAR_CRIPTO_URL,
      historicalDollarByDateSchema,
      options.timeoutMs,
    ),
  ]);

  if (!mepRes.ok) {
    return mepRes;
  }

  const blueGaps = blueRes.ok ? computeAlignedDailyGaps(mepRes.data, blueRes.data, maxDays) : [];
  const criptoGaps = criptoRes.ok
    ? computeAlignedDailyGaps(mepRes.data, criptoRes.data, maxDays)
    : [];

  if (blueGaps.length === 0 && criptoGaps.length === 0) {
    if (!blueRes.ok) return blueRes;
    if (!criptoRes.ok) return criptoRes;
    return {
      ok: false,
      code: 'INVALID_PAYLOAD',
      message: 'Sin fechas históricas alineadas entre MEP y Blue/Cripto en ArgentinaDatos',
    };
  }

  return {
    ok: true,
    data: { blueGaps, criptoGaps },
  };
}
