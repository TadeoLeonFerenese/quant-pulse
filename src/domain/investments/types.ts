import type {
  FixedIncomeEvaluationResult,
  MarketAssetKind,
  MarketAssetSignalResult,
} from '@/domain/math/investments';

export const DEFAULT_INVESTMENT_WATCHLIST: readonly string[] = [
  'NVDA',
  'SONY',
  'AAPL',
  'MSFT',
  'GOOGL',
  'AMZN',
  'TSLA',
  'SPY',
  'MELI',
  'KO',
  'YPFD',
  'GGAL',
  'AL30',
  'GD30',
];

export const DEFAULT_BOND_SYMBOLS: readonly string[] = [
  'AL30',
  'GD30',
  'AL35',
  'GD35',
  'AE38',
  'AL41',
  'AL30D',
  'GD30D',
];

export interface PlazoFijoRateEntry {
  readonly entity: string;
  readonly tnaClients: number;
  readonly tnaNonClients: number | null;
  readonly url: string | null;
}

export interface MarketAssetQuote {
  readonly symbol: string;
  readonly kind: MarketAssetKind;
  readonly price: number;
  readonly bid: number | null;
  readonly ask: number | null;
  readonly pctChange: number | null;
}

export interface InvestmentsMarketSnapshot {
  readonly plazoFijoRates: readonly PlazoFijoRateEntry[];
  readonly cedears: readonly MarketAssetQuote[];
  readonly stocks: readonly MarketAssetQuote[];
  readonly bonds: readonly MarketAssetQuote[];
  readonly notes: readonly MarketAssetQuote[];
  readonly capturedAtMs: number;
}

export interface EvaluatedInvestmentAsset {
  readonly quote: MarketAssetQuote;
  readonly evaluation: MarketAssetSignalResult;
}

export interface InvestmentsSignalEvaluation {
  readonly canRecommend: boolean;
  readonly bestPlazoFijo: PlazoFijoRateEntry | null;
  readonly allPlazoFijoRates: readonly PlazoFijoRateEntry[];
  readonly fixedIncomeEvaluation: FixedIncomeEvaluationResult | null;
  readonly bonds: readonly EvaluatedInvestmentAsset[];
  readonly cedears: readonly EvaluatedInvestmentAsset[];
  readonly stocks: readonly EvaluatedInvestmentAsset[];
  readonly notes: readonly EvaluatedInvestmentAsset[];
  readonly allCedears: readonly EvaluatedInvestmentAsset[];
  readonly allStocks: readonly EvaluatedInvestmentAsset[];
  readonly allBondsAndNotes: readonly EvaluatedInvestmentAsset[];
}
