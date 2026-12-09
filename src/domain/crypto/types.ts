import type { OhlcCandle } from '@/domain/charts/types';
import type {
  FundingCascadeResult,
  MarketRegimeResult,
  VaRAsymmetryResult,
} from '@/domain/math/cryptoRisk';

export const DEFAULT_CRYPTO_WATCHLIST: readonly string[] = [
  'BTC',
  'ETH',
  'ADA',
  'SOL',
  'BNB',
  'XRP',
  'LINK',
  'DOGE',
  'SUI',
  'DOT',
  'TON',
  'LTC',
  'UNI',
  'AAVE',
];

export const DEFAULT_CRYPTO_FAVORITES: readonly string[] = ['BTC', 'ETH', 'ADA', 'SOL'];

export function normalizeCryptoSymbol(symbol: string): string {
  return symbol.trim().toUpperCase();
}

export function toBinanceUsdtPair(symbol: string): string {
  return `${normalizeCryptoSymbol(symbol)}USDT`;
}

export interface CryptoMarketSnapshot {
  readonly symbol: string;
  readonly pair: string;
  readonly markPrice: number;
  readonly fundingRate: number;
  readonly openInterest: number;
  readonly openInterestChangePct: number;
  readonly dailyCloses: readonly number[];
  readonly dailyCandles?: readonly OhlcCandle[];
  readonly capturedAtMs: number;
}

export type CryptoSignalLevel =
  'VIABLE_ENTRY' | 'WAIT' | 'CASCADE_WARNING' | 'EXIT_PANIC' | 'BLOCKED';

export interface CryptoRiskEvaluation {
  readonly symbol: string;
  readonly signal: CryptoSignalLevel;
  readonly canRecommendArbitrage: boolean;
  readonly headline: string;
  readonly regime: MarketRegimeResult;
  readonly fundingCascade: FundingCascadeResult | null;
  readonly varAsymmetry: VaRAsymmetryResult;
}
