import { create } from 'zustand';
import { evaluateCryptoSignal } from '@/application/crypto/evaluateCryptoSignal';
import type { CryptoFearGreedSnapshot } from '@/domain/crypto/fearGreed';
import {
  DEFAULT_CRYPTO_FAVORITES,
  DEFAULT_CRYPTO_WATCHLIST,
  normalizeCryptoSymbol,
  type CryptoMarketSnapshot,
  type CryptoRiskEvaluation,
} from '@/domain/crypto/types';
import type { CryptoTrackingEntry } from '@/domain/math/cryptoTracking';

const LEGACY_WATCHLIST_KEY = 'quant-pulse:crypto-watchlist:v1';
const WATCHLIST_STORAGE_KEY = 'quant-pulse:crypto-watchlist:v2';
const FAVORITES_STORAGE_KEY = 'quant-pulse:crypto-favorites:v1';
const TRACKING_STORAGE_KEY = 'quant-pulse:crypto-tracking:v1';

const MAX_NOTE_LENGTH = 80;

export interface CryptoTrackingDraft {
  readonly symbol: string;
  readonly entryPrice?: number;
  readonly quantity?: number;
  readonly targetPrice?: number;
  readonly stopLossPrice?: number;
  readonly note?: string;
}

export interface CryptoStoreState {
  readonly watchlist: readonly string[];
  /** Synced ordered list of tracked symbols (kept for compatibility with legacy callers). */
  readonly favorites: readonly string[];
  readonly tracked: Readonly<Record<string, CryptoTrackingEntry>>;
  readonly snapshots: Readonly<Record<string, CryptoMarketSnapshot>>;
  readonly fearGreed: CryptoFearGreedSnapshot | null;
  addSymbol: (symbol: string) => void;
  removeSymbol: (symbol: string) => void;
  toggleTracked: (symbol: string) => void;
  toggleFavorite: (symbol: string) => void;
  upsertTracking: (draft: CryptoTrackingDraft) => void;
  removeTracking: (symbol: string) => void;
  setSnapshot: (snapshot: CryptoMarketSnapshot) => void;
  setFearGreed: (snapshot: CryptoFearGreedSnapshot) => void;
  reset: () => void;
}

function parsePositiveNumber(value: unknown): number | undefined {
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) {
    return undefined;
  }
  return value;
}

function sanitizeNote(value: unknown): string | undefined {
  if (typeof value !== 'string') {
    return undefined;
  }
  const trimmed = value.trim().slice(0, MAX_NOTE_LENGTH);
  return trimmed.length > 0 ? trimmed : undefined;
}

function buildTrackingEntry(draft: CryptoTrackingDraft, updatedAtMs: number): CryptoTrackingEntry {
  const symbol = normalizeCryptoSymbol(draft.symbol);
  const entryPrice = parsePositiveNumber(draft.entryPrice);
  const quantity = parsePositiveNumber(draft.quantity);
  const targetPrice = parsePositiveNumber(draft.targetPrice);
  const stopLossPrice = parsePositiveNumber(draft.stopLossPrice);
  const note = sanitizeNote(draft.note);

  return {
    symbol,
    ...(entryPrice !== undefined ? { entryPrice } : {}),
    ...(quantity !== undefined ? { quantity } : {}),
    ...(targetPrice !== undefined ? { targetPrice } : {}),
    ...(stopLossPrice !== undefined ? { stopLossPrice } : {}),
    ...(note !== undefined ? { note } : {}),
    updatedAtMs,
  };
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

function parseTrackingMap(raw: string | null): Record<string, CryptoTrackingEntry> | null {
  if (raw === null) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
      return null;
    }
    const entries: Record<string, CryptoTrackingEntry> = {};
    for (const [rawKey, rawValue] of Object.entries(parsed as Record<string, unknown>)) {
      if (typeof rawValue !== 'object' || rawValue === null) {
        continue;
      }
      const record = rawValue as Record<string, unknown>;
      const symbol = normalizeCryptoSymbol(
        typeof record.symbol === 'string' ? record.symbol : rawKey,
      );
      if (symbol.length === 0) {
        continue;
      }
      const updatedAtMs =
        typeof record.updatedAtMs === 'number' && Number.isFinite(record.updatedAtMs)
          ? record.updatedAtMs
          : Date.now();
      const entryPrice = parsePositiveNumber(record.entryPrice);
      const quantity = parsePositiveNumber(record.quantity);
      const targetPrice = parsePositiveNumber(record.targetPrice);
      const stopLossPrice = parsePositiveNumber(record.stopLossPrice);
      const note = sanitizeNote(record.note);
      entries[symbol] = buildTrackingEntry(
        {
          symbol,
          ...(entryPrice !== undefined ? { entryPrice } : {}),
          ...(quantity !== undefined ? { quantity } : {}),
          ...(targetPrice !== undefined ? { targetPrice } : {}),
          ...(stopLossPrice !== undefined ? { stopLossPrice } : {}),
          ...(note !== undefined ? { note } : {}),
        },
        updatedAtMs,
      );
    }
    return entries;
  } catch {
    return null;
  }
}

function persistJson(key: string, value: unknown): void {
  try {
    globalThis.localStorage.setItem(key, JSON.stringify(value));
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

function buildDefaultTrackedMap(
  symbols: readonly string[] = DEFAULT_CRYPTO_FAVORITES,
): Record<string, CryptoTrackingEntry> {
  const now = Date.now();
  const map: Record<string, CryptoTrackingEntry> = {};
  for (const rawSymbol of symbols) {
    const symbol = normalizeCryptoSymbol(rawSymbol);
    if (symbol.length > 0) {
      map[symbol] = { symbol, updatedAtMs: now };
    }
  }
  return map;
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
      persistJson(WATCHLIST_STORAGE_KEY, merged);
      return merged;
    }

    return [...DEFAULT_CRYPTO_WATCHLIST];
  } catch {
    return [...DEFAULT_CRYPTO_WATCHLIST];
  }
}

/**
 * Reads persisted tracking entries from localStorage, automatically migrating legacy
 * favorites (`quant-pulse:crypto-favorites:v1`) into `quant-pulse:crypto-tracking:v1`.
 */
export function readStoredTracking(): Record<string, CryptoTrackingEntry> {
  try {
    const storedTracking = parseTrackingMap(globalThis.localStorage.getItem(TRACKING_STORAGE_KEY));
    if (storedTracking !== null) {
      return storedTracking;
    }

    const legacyFavorites = parseSymbolList(globalThis.localStorage.getItem(FAVORITES_STORAGE_KEY));
    if (legacyFavorites !== null) {
      const migrated = buildDefaultTrackedMap(legacyFavorites);
      persistJson(TRACKING_STORAGE_KEY, migrated);
      return migrated;
    }

    return buildDefaultTrackedMap(DEFAULT_CRYPTO_FAVORITES);
  } catch {
    return buildDefaultTrackedMap(DEFAULT_CRYPTO_FAVORITES);
  }
}

const initialTracked = readStoredTracking();

export const useCryptoStore = create<CryptoStoreState>((set) => ({
  watchlist: readStoredWatchlist(),
  tracked: initialTracked,
  favorites: Object.keys(initialTracked),
  snapshots: {},
  fearGreed: null,

  addSymbol: (rawSymbol) => {
    const normalized = normalizeCryptoSymbol(rawSymbol);
    if (normalized.length === 0) {
      return;
    }
    set((prev) => {
      if (prev.watchlist.includes(normalized)) return prev;
      const next = [...prev.watchlist, normalized];
      persistJson(WATCHLIST_STORAGE_KEY, next);
      return { watchlist: next };
    });
  },

  removeSymbol: (rawSymbol) => {
    const normalized = normalizeCryptoSymbol(rawSymbol);
    set((prev) => {
      const nextWatchlist = prev.watchlist.filter((item) => item !== normalized);
      const nextTracked: Record<string, CryptoTrackingEntry> = {};
      for (const [sym, entry] of Object.entries(prev.tracked)) {
        if (sym !== normalized) {
          nextTracked[sym] = entry;
        }
      }
      const nextFavorites = Object.keys(nextTracked);
      persistJson(WATCHLIST_STORAGE_KEY, nextWatchlist);
      persistJson(TRACKING_STORAGE_KEY, nextTracked);
      persistJson(FAVORITES_STORAGE_KEY, nextFavorites);
      return {
        watchlist: nextWatchlist,
        tracked: nextTracked,
        favorites: nextFavorites,
      };
    });
  },

  toggleTracked: (rawSymbol) => {
    const normalized = normalizeCryptoSymbol(rawSymbol);
    if (normalized.length === 0) {
      return;
    }
    set((prev) => {
      const exists = prev.tracked[normalized] !== undefined;
      const nextTracked: Record<string, CryptoTrackingEntry> = {};
      if (exists) {
        for (const [sym, entry] of Object.entries(prev.tracked)) {
          if (sym !== normalized) {
            nextTracked[sym] = entry;
          }
        }
      } else {
        Object.assign(nextTracked, prev.tracked, {
          [normalized]: { symbol: normalized, updatedAtMs: Date.now() },
        });
      }

      const nextFavorites = Object.keys(nextTracked);
      const nextWatchlist =
        !exists && !prev.watchlist.includes(normalized)
          ? [...prev.watchlist, normalized]
          : prev.watchlist;

      persistJson(TRACKING_STORAGE_KEY, nextTracked);
      persistJson(FAVORITES_STORAGE_KEY, nextFavorites);
      if (nextWatchlist !== prev.watchlist) {
        persistJson(WATCHLIST_STORAGE_KEY, nextWatchlist);
      }

      return {
        watchlist: nextWatchlist,
        tracked: nextTracked,
        favorites: nextFavorites,
      };
    });
  },

  toggleFavorite: (rawSymbol) => {
    useCryptoStore.getState().toggleTracked(rawSymbol);
  },

  upsertTracking: (draft) => {
    const normalized = normalizeCryptoSymbol(draft.symbol);
    if (normalized.length === 0) {
      return;
    }
    set((prev) => {
      const entry = buildTrackingEntry({ ...draft, symbol: normalized }, Date.now());
      const nextTracked: Record<string, CryptoTrackingEntry> = {
        ...prev.tracked,
        [normalized]: entry,
      };
      const nextFavorites = Object.keys(nextTracked);
      const nextWatchlist = prev.watchlist.includes(normalized)
        ? prev.watchlist
        : [...prev.watchlist, normalized];

      persistJson(TRACKING_STORAGE_KEY, nextTracked);
      persistJson(FAVORITES_STORAGE_KEY, nextFavorites);
      if (nextWatchlist !== prev.watchlist) {
        persistJson(WATCHLIST_STORAGE_KEY, nextWatchlist);
      }

      return {
        watchlist: nextWatchlist,
        tracked: nextTracked,
        favorites: nextFavorites,
      };
    });
  },

  removeTracking: (rawSymbol) => {
    const normalized = normalizeCryptoSymbol(rawSymbol);
    if (normalized.length === 0) {
      return;
    }
    set((prev) => {
      if (prev.tracked[normalized] === undefined) {
        return prev;
      }
      const nextTracked: Record<string, CryptoTrackingEntry> = {};
      for (const [sym, entry] of Object.entries(prev.tracked)) {
        if (sym !== normalized) {
          nextTracked[sym] = entry;
        }
      }
      const nextFavorites = Object.keys(nextTracked);
      persistJson(TRACKING_STORAGE_KEY, nextTracked);
      persistJson(FAVORITES_STORAGE_KEY, nextFavorites);
      return {
        tracked: nextTracked,
        favorites: nextFavorites,
      };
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

  setFearGreed: (snapshot) => {
    set({ fearGreed: snapshot });
  },

  reset: () => {
    removeStoredKey(LEGACY_WATCHLIST_KEY);
    removeStoredKey(WATCHLIST_STORAGE_KEY);
    removeStoredKey(FAVORITES_STORAGE_KEY);
    removeStoredKey(TRACKING_STORAGE_KEY);
    const defaults = buildDefaultTrackedMap(DEFAULT_CRYPTO_FAVORITES);
    set({
      watchlist: [...DEFAULT_CRYPTO_WATCHLIST],
      tracked: defaults,
      favorites: Object.keys(defaults),
      snapshots: {},
      fearGreed: null,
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
