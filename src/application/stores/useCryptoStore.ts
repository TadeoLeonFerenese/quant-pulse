import { create } from 'zustand';
import { evaluateCryptoSignal } from '@/application/crypto/evaluateCryptoSignal';
import {
  DEFAULT_CRYPTO_FAVORITES,
  DEFAULT_CRYPTO_WATCHLIST,
  normalizeCryptoSymbol,
  type CryptoMarketSnapshot,
  type CryptoRiskEvaluation,
} from '@/domain/crypto/types';

const LEGACY_WATCHLIST_KEY = 'quant-pulse:crypto-watchlist:v1';
const WATCHLIST_STORAGE_KEY = 'quant-pulse:crypto-watchlist:v2';
const FAVORITES_STORAGE_KEY = 'quant-pulse:crypto-favorites:v1';

export interface CryptoStoreState {
  readonly watchlist: readonly string[];
  readonly favorites: readonly string[];
  readonly snapshots: Readonly<Record<string, CryptoMarketSnapshot>>;
  addSymbol: (symbol: string) => void;
  removeSymbol: (symbol: string) => void;
  toggleFavorite: (symbol: string) => void;
  setSnapshot: (snapshot: CryptoMarketSnapshot) => void;
  reset: () => void;
}

function parseSymbolList(raw: string | null): readonly string[] | null {
  if (raw === null) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return null;
    const valid = parsed
      .filter((item): item is string => typeof item === 'string')
      .map(normalizeCryptoSymbol)
      .filter((item) => item.length > 0);
    return Array.from(new Set(valid));
  } catch {
    return null;
  }
}

function persistList(key: string, list: readonly string[]): void {
  try {
    globalThis.localStorage.setItem(key, JSON.stringify(list));
  } catch {
    // Ignore storage errors
  }
}

function removeStoredKey(key: string): void {
  try {
    globalThis.localStorage.removeItem(key);
  } catch {
    // Ignore storage errors
  }
}

function readStoredWatchlist(): readonly string[] {
  try {
    const v2 = parseSymbolList(globalThis.localStorage.getItem(WATCHLIST_STORAGE_KEY));
    if (v2 !== null && v2.length > 0) {
      return v2;
    }

    // One-time merge from v1 so existing users keep custom tickers AND gain the expanded default list
    const v1 = parseSymbolList(globalThis.localStorage.getItem(LEGACY_WATCHLIST_KEY));
    if (v1 !== null && v1.length > 0) {
      const merged = Array.from(new Set([...v1, ...DEFAULT_CRYPTO_WATCHLIST]));
      persistList(WATCHLIST_STORAGE_KEY, merged);
      return merged;
    }

    return [...DEFAULT_CRYPTO_WATCHLIST];
  } catch {
    return [...DEFAULT_CRYPTO_WATCHLIST];
  }
}

function readStoredFavorites(): readonly string[] {
  try {
    const stored = parseSymbolList(globalThis.localStorage.getItem(FAVORITES_STORAGE_KEY));
    if (stored !== null) {
      return stored;
    }
    return [...DEFAULT_CRYPTO_FAVORITES];
  } catch {
    return [...DEFAULT_CRYPTO_FAVORITES];
  }
}

export const useCryptoStore = create<CryptoStoreState>((set) => ({
  watchlist: readStoredWatchlist(),
  favorites: readStoredFavorites(),
  snapshots: {},

  addSymbol: (rawSymbol) => {
    const normalized = normalizeCryptoSymbol(rawSymbol);
    if (normalized.length === 0) {
      return;
    }
    set((prev) => {
      if (prev.watchlist.includes(normalized)) return prev;
      const next = [...prev.watchlist, normalized];
      persistList(WATCHLIST_STORAGE_KEY, next);
      return { watchlist: next };
    });
  },

  removeSymbol: (rawSymbol) => {
    const normalized = normalizeCryptoSymbol(rawSymbol);
    set((prev) => {
      const nextWatchlist = prev.watchlist.filter((item) => item !== normalized);
      const nextFavorites = prev.favorites.filter((item) => item !== normalized);
      persistList(WATCHLIST_STORAGE_KEY, nextWatchlist);
      persistList(FAVORITES_STORAGE_KEY, nextFavorites);
      return { watchlist: nextWatchlist, favorites: nextFavorites };
    });
  },

  toggleFavorite: (rawSymbol) => {
    const normalized = normalizeCryptoSymbol(rawSymbol);
    if (normalized.length === 0) {
      return;
    }
    set((prev) => {
      const exists = prev.favorites.includes(normalized);
      const nextFavorites = exists
        ? prev.favorites.filter((item) => item !== normalized)
        : [...prev.favorites, normalized];
      const nextWatchlist =
        !exists && !prev.watchlist.includes(normalized)
          ? [...prev.watchlist, normalized]
          : prev.watchlist;
      persistList(FAVORITES_STORAGE_KEY, nextFavorites);
      if (nextWatchlist !== prev.watchlist) {
        persistList(WATCHLIST_STORAGE_KEY, nextWatchlist);
      }
      return { watchlist: nextWatchlist, favorites: nextFavorites };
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
    removeStoredKey(LEGACY_WATCHLIST_KEY);
    removeStoredKey(WATCHLIST_STORAGE_KEY);
    removeStoredKey(FAVORITES_STORAGE_KEY);
    set({
      watchlist: [...DEFAULT_CRYPTO_WATCHLIST],
      favorites: [...DEFAULT_CRYPTO_FAVORITES],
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
