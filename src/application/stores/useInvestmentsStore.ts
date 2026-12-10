import { create } from 'zustand';
import { evaluateInvestmentsSignal } from '@/application/investments/evaluateInvestmentsSignal';
import type { CryptoTrackingDraft } from '@/application/stores/useCryptoStore';
import {
  DEFAULT_INVESTMENT_WATCHLIST,
  type InvestmentsMarketSnapshot,
  type InvestmentsSignalEvaluation,
} from '@/domain/investments/types';
import type { CryptoTrackingEntry } from '@/domain/math/cryptoTracking';

const WATCHLIST_STORAGE_KEY = 'quant-pulse:investments-watchlist:v1';
const TRACKING_STORAGE_KEY = 'quant-pulse:investments-tracking:v1';
const MAX_NOTE_LENGTH = 80;

export type InvestmentTrackingDraft = CryptoTrackingDraft;
export type InvestmentTrackingEntry = CryptoTrackingEntry;

export interface InvestmentsStoreState {
  readonly watchlist: readonly string[];
  readonly tracked: Readonly<Record<string, InvestmentTrackingEntry>>;
  readonly snapshot: InvestmentsMarketSnapshot | null;
  readonly expectedMonthlyDevalPct: number;
  addSymbol: (symbol: string) => void;
  removeSymbol: (symbol: string) => void;
  toggleSymbol: (symbol: string) => void;
  upsertTracking: (draft: InvestmentTrackingDraft) => void;
  removeTracking: (symbol: string) => void;
  setSnapshot: (snapshot: InvestmentsMarketSnapshot) => void;
  setExpectedMonthlyDevalPct: (pct: number) => void;
  reset: () => void;
}

function normalizeSymbol(raw: string): string {
  return raw.trim().toUpperCase();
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

function buildTrackingEntry(
  draft: InvestmentTrackingDraft,
  updatedAtMs: number,
): InvestmentTrackingEntry {
  const symbol = normalizeSymbol(draft.symbol);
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
      .map(normalizeSymbol)
      .filter((item) => item.length > 0);
    return Array.from(new Set(valid));
  } catch {
    return null;
  }
}

function parseTrackingMap(raw: string | null): Record<string, InvestmentTrackingEntry> | null {
  if (raw === null) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
      return null;
    }
    const entries: Record<string, InvestmentTrackingEntry> = {};
    for (const [rawKey, rawValue] of Object.entries(parsed as Record<string, unknown>)) {
      if (typeof rawValue !== 'object' || rawValue === null) {
        continue;
      }
      const record = rawValue as Record<string, unknown>;
      const symbol = normalizeSymbol(typeof record.symbol === 'string' ? record.symbol : rawKey);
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
    // Storage unavailable (private mode / quota) — fail gracefully in memory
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
  symbols: readonly string[] = DEFAULT_INVESTMENT_WATCHLIST,
): Record<string, InvestmentTrackingEntry> {
  const now = Date.now();
  const map: Record<string, InvestmentTrackingEntry> = {};
  for (const rawSymbol of symbols) {
    const symbol = normalizeSymbol(rawSymbol);
    if (symbol.length > 0) {
      map[symbol] = { symbol, updatedAtMs: now };
    }
  }
  return map;
}

/**
 * Reads persisted investment tracking entries from localStorage, automatically migrating
 * legacy favorites (`quant-pulse:investments-watchlist:v1`) into `quant-pulse:investments-tracking:v1`.
 */
export function readStoredInvestmentTracking(): Record<string, InvestmentTrackingEntry> {
  try {
    const storedTracking = parseTrackingMap(globalThis.localStorage.getItem(TRACKING_STORAGE_KEY));
    if (storedTracking !== null) {
      return storedTracking;
    }

    const legacyWatchlist = parseSymbolList(globalThis.localStorage.getItem(WATCHLIST_STORAGE_KEY));
    if (legacyWatchlist !== null && legacyWatchlist.length > 0) {
      const migrated = buildDefaultTrackedMap(legacyWatchlist);
      persistJson(TRACKING_STORAGE_KEY, migrated);
      return migrated;
    }

    return buildDefaultTrackedMap(DEFAULT_INVESTMENT_WATCHLIST);
  } catch {
    return buildDefaultTrackedMap(DEFAULT_INVESTMENT_WATCHLIST);
  }
}

const initialTracked = readStoredInvestmentTracking();

export const useInvestmentsStore = create<InvestmentsStoreState>((set) => ({
  watchlist: Object.keys(initialTracked),
  tracked: initialTracked,
  snapshot: null,
  expectedMonthlyDevalPct: 2.0,

  addSymbol: (rawSymbol) => {
    const normalized = normalizeSymbol(rawSymbol);
    if (normalized.length === 0) {
      return;
    }
    set((prev) => {
      if (prev.tracked[normalized] !== undefined) return prev;
      const nextTracked: Record<string, InvestmentTrackingEntry> = {
        ...prev.tracked,
        [normalized]: { symbol: normalized, updatedAtMs: Date.now() },
      };
      const nextWatchlist = Object.keys(nextTracked);
      persistJson(TRACKING_STORAGE_KEY, nextTracked);
      persistJson(WATCHLIST_STORAGE_KEY, nextWatchlist);
      return { watchlist: nextWatchlist, tracked: nextTracked };
    });
  },

  removeSymbol: (rawSymbol) => {
    const normalized = normalizeSymbol(rawSymbol);
    set((prev) => {
      if (prev.tracked[normalized] === undefined && !prev.watchlist.includes(normalized)) {
        return prev;
      }
      const nextTracked: Record<string, InvestmentTrackingEntry> = {};
      for (const [sym, entry] of Object.entries(prev.tracked)) {
        if (sym !== normalized) {
          nextTracked[sym] = entry;
        }
      }
      const nextWatchlist = Object.keys(nextTracked);
      persistJson(TRACKING_STORAGE_KEY, nextTracked);
      persistJson(WATCHLIST_STORAGE_KEY, nextWatchlist);
      return { watchlist: nextWatchlist, tracked: nextTracked };
    });
  },

  toggleSymbol: (rawSymbol) => {
    const normalized = normalizeSymbol(rawSymbol);
    if (normalized.length === 0) {
      return;
    }
    set((prev) => {
      const exists = prev.tracked[normalized] !== undefined;
      const nextTracked: Record<string, InvestmentTrackingEntry> = {};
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
      const nextWatchlist = Object.keys(nextTracked);
      persistJson(TRACKING_STORAGE_KEY, nextTracked);
      persistJson(WATCHLIST_STORAGE_KEY, nextWatchlist);
      return { watchlist: nextWatchlist, tracked: nextTracked };
    });
  },

  upsertTracking: (draft) => {
    const normalized = normalizeSymbol(draft.symbol);
    if (normalized.length === 0) {
      return;
    }
    set((prev) => {
      const entry = buildTrackingEntry({ ...draft, symbol: normalized }, Date.now());
      const nextTracked: Record<string, InvestmentTrackingEntry> = {
        ...prev.tracked,
        [normalized]: entry,
      };
      const nextWatchlist = Object.keys(nextTracked);
      persistJson(TRACKING_STORAGE_KEY, nextTracked);
      persistJson(WATCHLIST_STORAGE_KEY, nextWatchlist);
      return { watchlist: nextWatchlist, tracked: nextTracked };
    });
  },

  removeTracking: (rawSymbol) => {
    useInvestmentsStore.getState().removeSymbol(rawSymbol);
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
    removeStoredKey(WATCHLIST_STORAGE_KEY);
    removeStoredKey(TRACKING_STORAGE_KEY);
    const defaults = buildDefaultTrackedMap(DEFAULT_INVESTMENT_WATCHLIST);
    set({
      watchlist: Object.keys(defaults),
      tracked: defaults,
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
