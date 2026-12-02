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
  type MarketAssetSignalLevel,
} from '@/domain/math/investments';

export interface EvaluateInvestmentsParams {
  readonly snapshot: InvestmentsMarketSnapshot | null;
  readonly watchlist: readonly string[];
  readonly expectedMonthlyDevalPct: number;
  readonly canRecommend: boolean;
}

const SIGNAL_PRIORITY: Readonly<Record<MarketAssetSignalLevel, number>> = {
  OPPORTUNITY: 0,
  TREND_UP: 1,
  NEUTRAL: 2,
  WAIT: 3,
  CAUTION: 4,
  BLOCKED: 5,
};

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

function evaluateAndSortCatalog(
  quotes: readonly MarketAssetQuote[],
): readonly EvaluatedInvestmentAsset[] {
  const seen = new Set<string>();
  const evaluated: EvaluatedInvestmentAsset[] = [];

  for (const quote of quotes) {
    if (seen.has(quote.symbol)) {
      continue;
    }
    seen.add(quote.symbol);
    evaluated.push({
      quote,
      evaluation: evaluateMarketAssetSignal(quote),
    });
  }

  evaluated.sort((a, b) => {
    const priorityDiff =
      SIGNAL_PRIORITY[a.evaluation.signal] - SIGNAL_PRIORITY[b.evaluation.signal];
    if (priorityDiff !== 0) {
      return priorityDiff;
    }
    return a.quote.symbol.localeCompare(b.quote.symbol, 'en');
  });

  return evaluated;
}

export function evaluateInvestmentsSignal(
  params: EvaluateInvestmentsParams,
): InvestmentsSignalEvaluation {
  const { snapshot, watchlist, expectedMonthlyDevalPct, canRecommend } = params;

  if (snapshot === null || !canRecommend) {
    return {
      canRecommend: false,
      bestPlazoFijo: null,
      allPlazoFijoRates: [],
      fixedIncomeEvaluation: null,
      bonds: [],
      cedears: [],
      stocks: [],
      notes: [],
      allCedears: [],
      allStocks: [],
      allBondsAndNotes: [],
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
  const noteMap = indexBySymbol(snapshot.notes);
  const stockMap = indexBySymbol(snapshot.stocks);
  const cedearMap = indexBySymbol(snapshot.cedears);

  const bondSet = new Set<string>(DEFAULT_BOND_SYMBOLS);
  const bonds: EvaluatedInvestmentAsset[] = [];
  const notes: EvaluatedInvestmentAsset[] = [];
  const stocks: EvaluatedInvestmentAsset[] = [];
  const cedears: EvaluatedInvestmentAsset[] = [];

  for (const rawSymbol of watchlist) {
    const symbol = normalizeSymbol(rawSymbol);
    if (symbol.length === 0) {
      continue;
    }

    const bondQuote = bondMap.get(symbol);
    if (bondQuote !== undefined) {
      bonds.push({ quote: bondQuote, evaluation: evaluateMarketAssetSignal(bondQuote) });
      continue;
    }

    const noteQuote = noteMap.get(symbol);
    if (noteQuote !== undefined) {
      notes.push({ quote: noteQuote, evaluation: evaluateMarketAssetSignal(noteQuote) });
      continue;
    }

    const stockQuote = stockMap.get(symbol);
    if (stockQuote !== undefined) {
      stocks.push({ quote: stockQuote, evaluation: evaluateMarketAssetSignal(stockQuote) });
      continue;
    }

    const cedearQuote = cedearMap.get(symbol);
    if (cedearQuote !== undefined) {
      cedears.push({ quote: cedearQuote, evaluation: evaluateMarketAssetSignal(cedearQuote) });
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
          plainSummary: 'Sin cotización disponible para este símbolo.',
        },
      });
    }
  }

  return {
    canRecommend: true,
    bestPlazoFijo,
    allPlazoFijoRates: snapshot.plazoFijoRates,
    fixedIncomeEvaluation,
    bonds,
    cedears,
    stocks,
    notes,
    allCedears: evaluateAndSortCatalog(snapshot.cedears),
    allStocks: evaluateAndSortCatalog(snapshot.stocks),
    allBondsAndNotes: evaluateAndSortCatalog([...snapshot.bonds, ...snapshot.notes]),
  };
}
