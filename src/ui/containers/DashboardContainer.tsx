import { Capacitor } from '@capacitor/core';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  cryptoSourceId,
  INVESTMENTS_SOURCE_ID,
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
import {
  selectInvestmentsEvaluation,
  useInvestmentsStore,
} from '@/application/stores/useInvestmentsStore';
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
import { InvestmentsSection } from '@/ui/organisms/InvestmentsSection';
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
  const [activeTab, setActiveTab] = useState<DashboardTabId>('dollars');
  const [hasCompletedInitialSync, setHasCompletedInitialSync] = useState(!autoRefreshOnMount);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isCryptoModalOpen, setIsCryptoModalOpen] = useState(false);
  const [isInvestmentsModalOpen, setIsInvestmentsModalOpen] = useState(false);
  const [simulatorValues, setSimulatorValues] = useState<CarrySimulatorFormValues>(
    DEFAULT_CARRY_SIMULATOR_VALUES,
  );

  const integrityState = useIntegrityStore();
  const macroState = useMacroStore();
  const investmentsState = useInvestmentsStore();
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
      setHasCompletedInitialSync(true);
      setIsRefreshing(false);
    }
  }, [deps]);

  useEffect(() => {
    let active = true;
    if (autoRefreshOnMount) {
      void refreshAllMarketData(deps).finally(() => {
        if (active) {
          setHasCompletedInitialSync(true);
        }
      });
    }

    const pollId = window.setInterval(() => {
      void refreshAllMarketData(deps);
    }, pollIntervalMs);

    const freshnessId = window.setInterval(() => {
      useIntegrityStore.getState().refreshFreshness(now());
    }, freshnessIntervalMs);

    return () => {
      active = false;
      window.clearInterval(pollId);
      window.clearInterval(freshnessId);
    };
  }, [autoRefreshOnMount, deps, freshnessIntervalMs, now, pollIntervalMs]);

  const isBootstrapping = !hasCompletedInitialSync;
  const globalSummary = selectGlobalIntegritySummary(integrityState);
  const hasAnyFreshSource = Object.values(integrityState.sources).some(
    (entry) => entry.status === 'FRESH',
  );
  const canRecommendMacro = selectCanRecommendSource(integrityState, MACRO_SOURCE_ID);
  const canRecommendInvestments = selectCanRecommendSource(integrityState, INVESTMENTS_SOURCE_ID);
  const canRecommendPix = selectCanRecommendSource(integrityState, PIX_SOURCE_ID);

  const macroEvaluation = selectMacroEvaluation(macroState, canRecommendMacro);
  const investmentsEvaluation = selectInvestmentsEvaluation(
    investmentsState,
    canRecommendInvestments,
  );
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

  const handleAddCryptoSymbol = useCallback(
    (symbol: string) => {
      useCryptoStore.getState().addSymbol(symbol);
      void refreshCryptoSymbol(symbol, deps);
    },
    [deps],
  );

  const handleRemoveCryptoSymbol = useCallback((symbol: string) => {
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
          isSyncing={isBootstrapping}
          isRefreshing={isRefreshing}
          onRefresh={() => {
            void runManualRefresh();
          }}
        />

        <FailClosedBanner
          degradedSourceIds={isBootstrapping ? [] : globalSummary.degradedSourceIds}
          warningReason={isBootstrapping ? null : globalSummary.warningReason}
        />

        <DashboardTabs activeTab={activeTab} onSelectTab={setActiveTab} />

        <main className="min-h-0 flex-1 overflow-y-auto pb-2">
          {activeTab === 'dollars' ? (
            <MacroTrafficLightCard
              quotes={macroState.quotes}
              evaluation={macroEvaluation}
              windowDays={macroState.windowDays}
              isLoading={isBootstrapping}
              onChangeWindowDays={macroState.setWindowDays}
            />
          ) : activeTab === 'investments' ? (
            <InvestmentsSection
              evaluation={investmentsEvaluation}
              expectedMonthlyDevalPct={investmentsState.expectedMonthlyDevalPct}
              isLoading={isBootstrapping}
              onChangeExpectedMonthlyDevalPct={investmentsState.setExpectedMonthlyDevalPct}
              onOpenManageModal={() => {
                setIsInvestmentsModalOpen(true);
              }}
            />
          ) : activeTab === 'crypto' ? (
            <CryptoWatchlistSection
              items={cryptoItems}
              onOpenManageModal={() => {
                setIsCryptoModalOpen(true);
              }}
            />
          ) : activeTab === 'pix' ? (
            <PixBestRateCard evaluation={pixEvaluation} onChangeCurrency={pixState.setCurrency} />
          ) : (
            <CarryTradeSimulatorCard
              quotes={macroState.quotes}
              canRecommend={canRecommendMacro}
              bestBankTnaPct={investmentsEvaluation.bestPlazoFijo?.tnaClients ?? null}
              values={simulatorValues}
              onChangeValues={setSimulatorValues}
            />
          )}
        </main>
      </div>

      <WatchlistModal
        isOpen={isCryptoModalOpen}
        watchlist={cryptoState.watchlist}
        onAddSymbol={handleAddCryptoSymbol}
        onRemoveSymbol={handleRemoveCryptoSymbol}
        onClose={() => {
          setIsCryptoModalOpen(false);
        }}
      />

      <WatchlistModal
        isOpen={isInvestmentsModalOpen}
        watchlist={investmentsState.watchlist}
        title="Gestionar Inversiones"
        description="Agregá o quitá CEDEARs y bonos argentinos (ej. TSLA, KO, MSFT, AL30)."
        inputLabel="Ticker (ej. TSLA)"
        placeholder="TSLA"
        pairSuffix=""
        onAddSymbol={(symbol) => {
          useInvestmentsStore.getState().addSymbol(symbol);
        }}
        onRemoveSymbol={(symbol) => {
          useInvestmentsStore.getState().removeSymbol(symbol);
        }}
        onClose={() => {
          setIsInvestmentsModalOpen(false);
        }}
      />
    </div>
  );
}
