import { create } from 'zustand';
import { evaluateCryptoSignal } from '@/application/crypto/evaluateCryptoSignal';
import {
  DEFAULT_CRYPTO_WATCHLIST,
  normalizeCryptoSymbol,
  type CryptoMarketSnapshot,
  type CryptoRiskEvaluation,
} from '@/domain/crypto/types';

const STORAGE_KEY = 'quant-pulse:crypto-watchlist:v1';

export interface CryptoStoreState {
  readonly watchlist: readonly string[];
  readonly snapshots: Readonly<Record<string, CryptoMarketSnapshot>>;
  addSymbol: (symbol: string) => void;
  removeSymbol: (symbol: string) => void;
  setSnapshot: (snapshot: CryptoMarketSnapshot) => void;
  reset: () => void;
}

function readStoredWatchlist(): readonly string[] {
  try {
    const raw = globalThis.localStorage.getItem(STORAGE_KEY);
    if (raw === null) return [...DEFAULT_CRYPTO_WATCHLIST];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [...DEFAULT_CRYPTO_WATCHLIST];
    const valid = parsed
      .filter((item): item is string => typeof item === 'string')
      .map(normalizeCryptoSymbol)
      .filter((item) => item.length > 0);
    return valid.length > 0 ? Array.from(new Set(valid)) : [...DEFAULT_CRYPTO_WATCHLIST];
  } catch {
    return [...DEFAULT_CRYPTO_WATCHLIST];
  }
}

function persistWatchlist(watchlist: readonly string[]): void {
  try {
    globalThis.localStorage.setItem(STORAGE_KEY, JSON.stringify(watchlist));
  } catch {
    // Ignore storage errors
  }
}

function clearStoredWatchlist(): void {
  try {
    globalThis.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
}

export const useCryptoStore = create<CryptoStoreState>((set) => ({
  watchlist: readStoredWatchlist(),
  snapshots: {},

  addSymbol: (rawSymbol) => {
    const normalized = normalizeCryptoSymbol(rawSymbol);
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
    const normalized = normalizeCryptoSymbol(rawSymbol);
    set((prev) => {
      const next = prev.watchlist.filter((item) => item !== normalized);
      persistWatchlist(next);
      return { watchlist: next };
    });
  },

  setSnapshot: (snapshot) => {
    const normalized = normalizeCryptoSymbol(snapshot.symbol);
    set((prev) => ({
      snapshots: {
        ...prev.snapshots,
        [normalized]: { ...snapshot, symbol: normalized },
      },
    }));
  },

  reset: () => {
    clearStoredWatchlist();
    set({
      watchlist: [...DEFAULT_CRYPTO_WATCHLIST],
      snapshots: {},
    });
  },
}));

export function selectCryptoEvaluation(
  state: CryptoStoreState,
  rawSymbol: string,
  targetUpsidePrice: number,
  canRecommendArbitrage: boolean,
): CryptoRiskEvaluation | null {
  const normalized = normalizeCryptoSymbol(rawSymbol);
  const snapshot = state.snapshots[normalized];
  if (snapshot === undefined) {
    return null;
  }

  return evaluateCryptoSignal({
    snapshot,
    targetUpsidePrice,
    canRecommendArbitrage,
  });
}
