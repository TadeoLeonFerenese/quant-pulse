import type {
  PixProviderRateInput,
  PixQuoteCurrency,
  PixRankingResult,
} from '@/domain/math/pixArbitrage';

export interface PixProviderQuote extends PixProviderRateInput {
  readonly logoUrl: string | null;
}

export type PixSignalLevel = 'BEST_RATE' | 'NO_DATA' | 'BLOCKED';

export interface PixSignalEvaluation {
  readonly signal: PixSignalLevel;
  readonly canRecommend: boolean;
  readonly currency: PixQuoteCurrency;
  readonly headline: string;
  readonly ranking: PixRankingResult;
}
