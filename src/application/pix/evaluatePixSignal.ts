import { rankPixProviders, type PixQuoteCurrency } from '@/domain/math/pixArbitrage';
import type { PixProviderQuote, PixSignalEvaluation } from '@/domain/pix/types';

export interface EvaluatePixSignalParams {
  readonly providers: readonly PixProviderQuote[];
  readonly currency: PixQuoteCurrency;
  readonly canRecommend: boolean;
}

export function evaluatePixSignal(params: EvaluatePixSignalParams): PixSignalEvaluation {
  const { providers, currency, canRecommend } = params;
  const ranking = rankPixProviders(providers, currency);

  if (!canRecommend) {
    return {
      signal: 'BLOCKED',
      canRecommend: false,
      currency,
      headline: 'PIX: recomendaciones bloqueadas por integridad de datos',
      ranking,
    };
  }

  if (ranking.status === 'NO_QUOTES') {
    return {
      signal: 'NO_DATA',
      canRecommend: false,
      currency,
      headline: `Sin cotizaciones PIX disponibles para ${currency}`,
      ranking,
    };
  }

  return {
    signal: 'BEST_RATE',
    canRecommend: true,
    currency,
    headline: `Más barato hoy: ${ranking.cheapest.displayName}`,
    ranking,
  };
}
