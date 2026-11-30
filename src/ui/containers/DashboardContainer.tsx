import { Capacitor } from '@capacitor/core';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  cryptoSourceId,
  MACRO_SOURCE_ID,
  PIX_SOURCE_ID,
  refreshAllMarketData,
  refreshCryptoSymbol,
  type RefreshMarketDataDeps,
} from '@/application/dashboard/refreshMarketData';
import { selectCryptoEvaluation, useCryptoStore } from '@/application/stores/useCryptoStore';
import {
  selectCanRecommendSource,
  selectGlobalIntegritySummary,
  useIntegrityStore,
} from '@/application/stores/useIntegrityStore';
import { selectMacroEvaluation, useMacroStore } from '@/application/stores/useMacroStore';
import { selectPixEvaluation, usePixStore } from '@/application/stores/usePixStore';
import type { HttpFetcherPort, SnapshotCachePort } from '@/domain/integrity/ports';
import { deriveRollingUpsideTarget } from '@/domain/math/cryptoRisk';
import { IndexedDbSnapshotCache } from '@/infrastructure/cache/indexedDbCache';
import { createCapacitorNativeFetcher } from '@/infrastructure/http/nativeSafeFetch';
import { createSafeFetcher } from '@/infrastructure/http/safeFetch';
import { DashboardHeader } from '@/ui/molecules/DashboardHeader';
import { DashboardTabs, type DashboardTabId } from '@/ui/molecules/DashboardTabs';
import { FailClosedBanner } from '@/ui/molecules/FailClosedBanner';
import {
  CarryTradeSimulatorCard,
  DEFAULT_CARRY_SIMULATOR_VALUES,
  type CarrySimulatorFormValues,
} from '@/ui/organisms/CarryTradeSimulatorCard';
import {
  CryptoWatchlistSection,
  type CryptoWatchlistItem,
} from '@/ui/organisms/CryptoWatchlistSection';
import { MacroTrafficLightCard } from '@/ui/organisms/MacroTrafficLightCard';
import { PixBestRateCard } from '@/ui/organisms/PixBestRateCard';
import { WatchlistModal } from '@/ui/organisms/WatchlistModal';

const DEFAULT_POLL_INTERVAL_MS = 60_000;
const DEFAULT_FRESHNESS_INTERVAL_MS = 30_000;

export interface DashboardContainerProps {
  readonly fetcher?: HttpFetcherPort;
  readonly cache?: SnapshotCachePort;
  readonly now?: () => number;
  readonly pollIntervalMs?: number;
  readonly freshnessIntervalMs?: number;
  readonly autoRefreshOnMount?: boolean;
}

export function DashboardContainer({
  fetcher: providedFetcher,
  cache: providedCache,
  now = Date.now,
  pollIntervalMs = DEFAULT_POLL_INTERVAL_MS,
  freshnessIntervalMs = DEFAULT_FRESHNESS_INTERVAL_MS,
  autoRefreshOnMount = true,
}: DashboardContainerProps) {
  const [activeTab, setActiveTab] = useState<DashboardTabId>('overview');
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isWatchlistModalOpen, setIsWatchlistModalOpen] = useState(false);
  const [simulatorValues, setSimulatorValues] = useState<CarrySimulatorFormValues>(
    DEFAULT_CARRY_SIMULATOR_VALUES,
  );

  const integrityState = useIntegrityStore();
  const macroState = useMacroStore();
  const cryptoState = useCryptoStore();
  const pixState = usePixStore();

  const deps = useMemo<RefreshMarketDataDeps>(() => {
    const fetcher = providedFetcher ?? createSafeFetcher();
    const pixFetcher =
      providedFetcher === undefined && Capacitor.isNativePlatform()
        ? createCapacitorNativeFetcher()
        : undefined;

    return {
      fetcher,
      ...(pixFetcher !== undefined ? { pixFetcher } : {}),
      cache: providedCache ?? new IndexedDbSnapshotCache(),
      now,
    };
  }, [providedFetcher, providedCache, now]);

  const runManualRefresh = useCallback(async () => {
    setIsRefreshing(true);
    try {
      await refreshAllMarketData(deps);
    } finally {
      setIsRefreshing(false);
    }
  }, [deps]);

  useEffect(() => {
    if (autoRefreshOnMount) {
      void refreshAllMarketData(deps);
    }

    const pollId = window.setInterval(() => {
      void refreshAllMarketData(deps);
    }, pollIntervalMs);

    const freshnessId = window.setInterval(() => {
      useIntegrityStore.getState().refreshFreshness(now());
    }, freshnessIntervalMs);

    return () => {
      window.clearInterval(pollId);
      window.clearInterval(freshnessId);
    };
  }, [autoRefreshOnMount, deps, freshnessIntervalMs, now, pollIntervalMs]);

  const globalSummary = selectGlobalIntegritySummary(integrityState);
  const hasAnyFreshSource = Object.values(integrityState.sources).some(
    (entry) => entry.status === 'FRESH',
  );
  const canRecommendMacro = selectCanRecommendSource(integrityState, MACRO_SOURCE_ID);
  const canRecommendPix = selectCanRecommendSource(integrityState, PIX_SOURCE_ID);

  const macroEvaluation = selectMacroEvaluation(macroState, canRecommendMacro);
  const pixEvaluation = selectPixEvaluation(pixState, canRecommendPix);

  const cryptoItems: readonly CryptoWatchlistItem[] = cryptoState.watchlist.map((symbol) => {
    const snapshot = cryptoState.snapshots[symbol] ?? null;
    const canRecommendAsset = selectCanRecommendSource(integrityState, cryptoSourceId(symbol));
    const targetUpsidePrice =
      snapshot !== null
        ? (deriveRollingUpsideTarget(snapshot.dailyCloses, snapshot.markPrice) ??
          snapshot.markPrice)
        : 0;
    const evaluation =
      snapshot !== null
        ? selectCryptoEvaluation(cryptoState, symbol, targetUpsidePrice, canRecommendAsset)
        : null;

    return {
      symbol,
      snapshot,
      evaluation,
    };
  });

  const handleAddSymbol = useCallback(
    (symbol: string) => {
      useCryptoStore.getState().addSymbol(symbol);
      void refreshCryptoSymbol(symbol, deps);
    },
    [deps],
  );

  const handleRemoveSymbol = useCallback((symbol: string) => {
    useCryptoStore.getState().removeSymbol(symbol);
    useIntegrityStore.getState().removeSource(cryptoSourceId(symbol));
  }, []);

  return (
    <div className="flex h-full w-full flex-col overflow-hidden bg-slate-950 text-slate-100">
      <div className="mx-auto flex h-full w-full max-w-5xl flex-col gap-3 p-2.5 sm:gap-4 sm:p-6">
        <DashboardHeader
          status={globalSummary.status}
          capturedAtMs={globalSummary.capturedAtMs}
          isPartial={globalSummary.status === 'OFFLINE_EMPTY' && hasAnyFreshSource}
          isRefreshing={isRefreshing}
          onRefresh={() => {
            void runManualRefresh();
          }}
        />

        <FailClosedBanner
          degradedSourceIds={globalSummary.degradedSourceIds}
          warningReason={globalSummary.warningReason}
        />

        <DashboardTabs activeTab={activeTab} onSelectTab={setActiveTab} />

        <main className="min-h-0 flex-1 overflow-y-auto pb-2">
          {activeTab === 'overview' ? (
            <div className="grid grid-cols-1 gap-3 sm:gap-6 md:grid-cols-2">
              <MacroTrafficLightCard
                quotes={macroState.quotes}
                evaluation={macroEvaluation}
                windowDays={macroState.windowDays}
                onChangeWindowDays={macroState.setWindowDays}
              />
              <CryptoWatchlistSection
                items={cryptoItems}
                onOpenManageModal={() => {
                  setIsWatchlistModalOpen(true);
                }}
              />
            </div>
          ) : activeTab === 'pix' ? (
            <PixBestRateCard evaluation={pixEvaluation} onChangeCurrency={pixState.setCurrency} />
          ) : (
            <CarryTradeSimulatorCard
              quotes={macroState.quotes}
              canRecommend={canRecommendMacro}
              values={simulatorValues}
              onChangeValues={setSimulatorValues}
            />
          )}
        </main>
      </div>

      <WatchlistModal
        isOpen={isWatchlistModalOpen}
        watchlist={cryptoState.watchlist}
        onAddSymbol={handleAddSymbol}
        onRemoveSymbol={handleRemoveSymbol}
        onClose={() => {
          setIsWatchlistModalOpen(false);
        }}
      />
    </div>
  );
}
