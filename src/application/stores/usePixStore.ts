import { create } from 'zustand';
import { evaluatePixSignal } from '@/application/pix/evaluatePixSignal';
import type { PixQuoteCurrency } from '@/domain/math/pixArbitrage';
import type { PixProviderQuote, PixSignalEvaluation } from '@/domain/pix/types';

export interface PixStoreState {
  readonly providers: readonly PixProviderQuote[];
  readonly currency: PixQuoteCurrency;
  setProviders: (providers: readonly PixProviderQuote[]) => void;
  setCurrency: (currency: PixQuoteCurrency) => void;
  reset: () => void;
}

export const usePixStore = create<PixStoreState>((set) => ({
  providers: [],
  currency: 'ARS',

  setProviders: (providers) => {
    set({ providers });
  },

  setCurrency: (currency) => {
    set({ currency });
  },

  reset: () => {
    set({ providers: [], currency: 'ARS' });
  },
}));

export function selectPixEvaluation(
  state: PixStoreState,
  canRecommend: boolean,
): PixSignalEvaluation {
  return evaluatePixSignal({
    providers: state.providers,
    currency: state.currency,
    canRecommend,
  });
}
