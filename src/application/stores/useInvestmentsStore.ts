import { create } from 'zustand';
import { evaluateInvestmentsSignal } from '@/application/investments/evaluateInvestmentsSignal';
import {
  DEFAULT_INVESTMENT_WATCHLIST,
  type InvestmentsMarketSnapshot,
  type InvestmentsSignalEvaluation,
} from '@/domain/investments/types';

const STORAGE_KEY = 'quant-pulse:investments-watchlist:v1';

export interface InvestmentsStoreState {
  readonly watchlist: readonly string[];
  readonly snapshot: InvestmentsMarketSnapshot | null;
  readonly expectedMonthlyDevalPct: number;
  addSymbol: (symbol: string) => void;
  removeSymbol: (symbol: string) => void;
  toggleSymbol: (symbol: string) => void;
  setSnapshot: (snapshot: InvestmentsMarketSnapshot) => void;
  setExpectedMonthlyDevalPct: (pct: number) => void;
  reset: () => void;
}

function normalizeSymbol(raw: string): string {
  return raw.trim().toUpperCase();
}

function readStoredWatchlist(): readonly string[] {
  try {
    const raw = globalThis.localStorage.getItem(STORAGE_KEY);
    if (raw === null) return [...DEFAULT_INVESTMENT_WATCHLIST];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [...DEFAULT_INVESTMENT_WATCHLIST];
    const valid = parsed
      .filter((item): item is string => typeof item === 'string')
      .map(normalizeSymbol)
      .filter((item) => item.length > 0);
    return valid.length > 0 ? Array.from(new Set(valid)) : [...DEFAULT_INVESTMENT_WATCHLIST];
  } catch {
    return [...DEFAULT_INVESTMENT_WATCHLIST];
  }
}

function persistWatchlist(watchlist: readonly string[]): void {
  try {
    globalThis.localStorage.setItem(STORAGE_KEY, JSON.stringify(watchlist));
  } catch {
    // Storage unavailable (private mode / quota) — fail gracefully in memory
  }
}

function clearStoredWatchlist(): void {
  try {
    globalThis.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
}

export const useInvestmentsStore = create<InvestmentsStoreState>((set) => ({
  watchlist: readStoredWatchlist(),
  snapshot: null,
  expectedMonthlyDevalPct: 2.0,

  addSymbol: (rawSymbol) => {
    const normalized = normalizeSymbol(rawSymbol);
    if (normalized.length === 0) {
      return;
    }
    set((prev) => {
      if (prev.watchlist.includes(normalized)) return prev;
      const next = [...prev.watchlist, normalized];
      persistWatchlist(next);
      return { watchlist: next };
    });
  },

  removeSymbol: (rawSymbol) => {
    const normalized = normalizeSymbol(rawSymbol);
    set((prev) => {
      const next = prev.watchlist.filter((item) => item !== normalized);
      persistWatchlist(next);
      return { watchlist: next };
    });
  },

  toggleSymbol: (rawSymbol) => {
    const normalized = normalizeSymbol(rawSymbol);
    if (normalized.length === 0) {
      return;
    }
    set((prev) => {
      const exists = prev.watchlist.includes(normalized);
      const next = exists
        ? prev.watchlist.filter((item) => item !== normalized)
        : [...prev.watchlist, normalized];
      persistWatchlist(next);
      return { watchlist: next };
    });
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
    clearStoredWatchlist();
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
