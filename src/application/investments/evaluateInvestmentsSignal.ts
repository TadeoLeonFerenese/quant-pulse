import {
  DEFAULT_BOND_SYMBOLS,
  type EvaluatedInvestmentAsset,
  type InvestmentsMarketSnapshot,
  type InvestmentsSignalEvaluation,
  type MarketAssetQuote,
} from '@/domain/investments/types';
import {
  evaluateFixedIncomeOpportunity,
  evaluateMarketAssetSignal,
} from '@/domain/math/investments';

export interface EvaluateInvestmentsParams {
  readonly snapshot: InvestmentsMarketSnapshot | null;
  readonly watchlist: readonly string[];
  readonly expectedMonthlyDevalPct: number;
  readonly canRecommend: boolean;
}

function normalizeSymbol(raw: string): string {
  return raw.trim().toUpperCase();
}

function indexBySymbol(quotes: readonly MarketAssetQuote[]): ReadonlyMap<string, MarketAssetQuote> {
  const map = new Map<string, MarketAssetQuote>();
  for (const quote of quotes) {
    if (!map.has(quote.symbol)) {
      map.set(quote.symbol, quote);
    }
  }
  return map;
}

export function evaluateInvestmentsSignal(
  params: EvaluateInvestmentsParams,
): InvestmentsSignalEvaluation {
  const { snapshot, watchlist, expectedMonthlyDevalPct, canRecommend } = params;

  if (snapshot === null || !canRecommend) {
    return {
      canRecommend: false,
      bestPlazoFijo: null,
      fixedIncomeEvaluation: null,
      bonds: [],
      cedears: [],
    };
  }

  const bestPlazoFijo = snapshot.plazoFijoRates[0] ?? null;
  const fixedIncomeEvaluation =
    bestPlazoFijo !== null
      ? evaluateFixedIncomeOpportunity({
          tnaPct: bestPlazoFijo.tnaClients,
          expectedMonthlyDevalPct,
        })
      : null;

  const bondMap = indexBySymbol(snapshot.bonds);
  const cedearMap = indexBySymbol(snapshot.cedears);

  const bondSet = new Set<string>(DEFAULT_BOND_SYMBOLS);
  const bonds: EvaluatedInvestmentAsset[] = [];
  const cedears: EvaluatedInvestmentAsset[] = [];

  for (const rawSymbol of watchlist) {
    const symbol = normalizeSymbol(rawSymbol);
    if (symbol.length === 0) {
      continue;
    }

    const bondQuote = bondMap.get(symbol);
    if (bondQuote !== undefined) {
      bonds.push({
        quote: bondQuote,
        evaluation: evaluateMarketAssetSignal(bondQuote),
      });
      continue;
    }

    const cedearQuote = cedearMap.get(symbol);
    if (cedearQuote !== undefined) {
      cedears.push({
        quote: cedearQuote,
        evaluation: evaluateMarketAssetSignal(cedearQuote),
      });
      continue;
    }

    if (bondSet.has(symbol)) {
      bonds.push({
        quote: { symbol, kind: 'BONO', price: 0, bid: null, ask: null, pctChange: null },
        evaluation: {
          symbol,
          kind: 'BONO',
          signal: 'BLOCKED',
          spreadPct: null,
          plainSummary: 'Sin cotización disponible en este momento.',
        },
      });
    } else {
      cedears.push({
        quote: { symbol, kind: 'CEDEAR', price: 0, bid: null, ask: null, pctChange: null },
        evaluation: {
          symbol,
          kind: 'CEDEAR',
          signal: 'BLOCKED',
          spreadPct: null,
          plainSummary: 'Sin cotización CEDEAR disponible para este símbolo.',
        },
      });
    }
  }

  return {
    canRecommend: true,
    bestPlazoFijo,
    fixedIncomeEvaluation,
    bonds,
    cedears,
  };
}
