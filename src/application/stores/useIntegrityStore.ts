import { create } from 'zustand';
import { classifyFreshness, STALE_THRESHOLD_MS } from '@/domain/integrity/freshness';
import {
  canRecommendArbitrage,
  type IntegrityStatus,
  type SourceIntegrityState,
} from '@/domain/integrity/types';
import { appendTrustedTick, type PriceTick } from '@/domain/math/outlierGuard';

export interface IntegrityStoreState {
  readonly sources: Readonly<Record<string, SourceIntegrityState>>;
  readonly baselines: Readonly<Record<string, readonly PriceTick[]>>;
  recordOutcome: (state: SourceIntegrityState, acceptedTick: PriceTick | null) => void;
  removeSource: (sourceId: string) => void;
  refreshFreshness: (nowMs: number, staleThresholdMs?: number) => void;
  reset: () => void;
}

export interface GlobalIntegritySummary {
  readonly status: IntegrityStatus;
  readonly capturedAtMs: number | null;
  readonly canRecommendArbitrage: boolean;
  readonly warningReason: string | null;
  readonly degradedSourceIds: readonly string[];
}

const STATUS_SEVERITY: Readonly<Record<IntegrityStatus, number>> = {
  FRESH: 0,
  OFFLINE_FALLBACK: 1,
  STALE: 2,
  OFFLINE_EMPTY: 3,
  ANOMALY_BLOCKED: 4,
};

export const useIntegrityStore = create<IntegrityStoreState>((set) => ({
  sources: {},
  baselines: {},

  recordOutcome: (sourceState, acceptedTick) => {
    set((prev) => {
      const nextBaselines =
        acceptedTick !== null
          ? {
              ...prev.baselines,
              [sourceState.sourceId]: appendTrustedTick(
                prev.baselines[sourceState.sourceId] ?? [],
                acceptedTick,
              ),
            }
          : prev.baselines;

      return {
        sources: {
          ...prev.sources,
          [sourceState.sourceId]: sourceState,
        },
        baselines: nextBaselines,
      };
    });
  },

  removeSource: (sourceId) => {
    set((prev) => {
      const nextSources: Record<string, SourceIntegrityState> = {};
      for (const [id, entry] of Object.entries(prev.sources)) {
        if (id !== sourceId) {
          nextSources[id] = entry;
        }
      }
      const nextBaselines: Record<string, readonly PriceTick[]> = {};
      for (const [id, ticks] of Object.entries(prev.baselines)) {
        if (id !== sourceId) {
          nextBaselines[id] = ticks;
        }
      }
      return {
        sources: nextSources,
        baselines: nextBaselines,
      };
    });
  },

  refreshFreshness: (nowMs, staleThresholdMs = STALE_THRESHOLD_MS) => {
    set((prev) => {
      const nextSources: Record<string, SourceIntegrityState> = {};
      for (const [id, entry] of Object.entries(prev.sources)) {
        if (
          entry.status === 'FRESH' &&
          entry.snapshot !== null &&
          classifyFreshness(entry.snapshot.capturedAtMs, nowMs, staleThresholdMs) === 'STALE'
        ) {
          const nextStatus: IntegrityStatus = 'STALE';
          nextSources[id] = {
            ...entry,
            status: nextStatus,
            canRecommendArbitrage: canRecommendArbitrage(nextStatus),
            warningReason: 'Datos con más de 10 min: recomendaciones bloqueadas',
          };
        } else {
          nextSources[id] = entry;
        }
      }
      return { sources: nextSources };
    });
  },

  reset: () => {
    set({ sources: {}, baselines: {} });
  },
}));

export function selectCanRecommendArbitrage(state: IntegrityStoreState): boolean {
  const entries = Object.values(state.sources);
  if (entries.length === 0) {
    return false;
  }
  return entries.every((entry) => entry.canRecommendArbitrage);
}

export function selectCanRecommendSource(state: IntegrityStoreState, sourceId: string): boolean {
  return state.sources[sourceId]?.canRecommendArbitrage === true;
}

export function selectGlobalIntegritySummary(state: IntegrityStoreState): GlobalIntegritySummary {
  const entries = Object.values(state.sources);
  if (entries.length === 0) {
    return {
      status: 'OFFLINE_EMPTY',
      capturedAtMs: null,
      canRecommendArbitrage: false,
      warningReason: null,
      degradedSourceIds: [],
    };
  }

  let worstStatus: IntegrityStatus = 'FRESH';
  let worstWarning: string | null = null;
  let oldestCapturedAtMs: number | null = null;
  const degradedSourceIds: string[] = [];

  for (const entry of entries) {
    if (entry.snapshot !== null) {
      if (oldestCapturedAtMs === null || entry.snapshot.capturedAtMs < oldestCapturedAtMs) {
        oldestCapturedAtMs = entry.snapshot.capturedAtMs;
      }
    }

    if (!entry.canRecommendArbitrage) {
      degradedSourceIds.push(entry.sourceId);
    }

    if (STATUS_SEVERITY[entry.status] > STATUS_SEVERITY[worstStatus]) {
      worstStatus = entry.status;
      worstWarning = entry.warningReason;
    } else if (
      STATUS_SEVERITY[entry.status] === STATUS_SEVERITY[worstStatus] &&
      worstWarning === null &&
      entry.warningReason !== null
    ) {
      worstWarning = entry.warningReason;
    }
  }

  degradedSourceIds.sort((a, b) => a.localeCompare(b, 'en'));

  return {
    status: worstStatus,
    capturedAtMs: oldestCapturedAtMs,
    canRecommendArbitrage: degradedSourceIds.length === 0,
    warningReason: worstStatus === 'FRESH' ? null : worstWarning,
    degradedSourceIds,
  };
}
