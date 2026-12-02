import { create } from 'zustand';
import { evaluateInvestmentsSignal } from '@/application/investments/evaluateInvestmentsSignal';
import {
  DEFAULT_INVESTMENT_WATCHLIST,
  type InvestmentsMarketSnapshot,
  type InvestmentsSignalEvaluation,
} from '@/domain/investments/types';

export interface InvestmentsStoreState {
  readonly watchlist: readonly string[];
  readonly snapshot: InvestmentsMarketSnapshot | null;
  readonly expectedMonthlyDevalPct: number;
  addSymbol: (symbol: string) => void;
  removeSymbol: (symbol: string) => void;
  setSnapshot: (snapshot: InvestmentsMarketSnapshot) => void;
  setExpectedMonthlyDevalPct: (pct: number) => void;
  reset: () => void;
}

function normalizeSymbol(raw: string): string {
  return raw.trim().toUpperCase();
}

export const useInvestmentsStore = create<InvestmentsStoreState>((set) => ({
  watchlist: [...DEFAULT_INVESTMENT_WATCHLIST],
  snapshot: null,
  expectedMonthlyDevalPct: 2.0,

  addSymbol: (rawSymbol) => {
    const normalized = normalizeSymbol(rawSymbol);
    if (normalized.length === 0) {
      return;
    }
    set((prev) =>
      prev.watchlist.includes(normalized) ? prev : { watchlist: [...prev.watchlist, normalized] },
    );
  },

  removeSymbol: (rawSymbol) => {
    const normalized = normalizeSymbol(rawSymbol);
    set((prev) => ({
      watchlist: prev.watchlist.filter((item) => item !== normalized),
    }));
  },

  setSnapshot: (snapshot) => {
    set({ snapshot });
  },

  setExpectedMonthlyDevalPct: (pct) => {
    if (!Number.isFinite(pct) || pct <= -100) {
      return;
    }
    set({ expectedMonthlyDevalPct: pct });
  },

  reset: () => {
    set({
      watchlist: [...DEFAULT_INVESTMENT_WATCHLIST],
      snapshot: null,
      expectedMonthlyDevalPct: 2.0,
    });
  },
}));

export function selectInvestmentsEvaluation(
  state: InvestmentsStoreState,
  canRecommend: boolean,
): InvestmentsSignalEvaluation {
  return evaluateInvestmentsSignal({
    snapshot: state.snapshot,
    watchlist: state.watchlist,
    expectedMonthlyDevalPct: state.expectedMonthlyDevalPct,
    canRecommend,
  });
}
