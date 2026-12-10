import { Capacitor } from '@capacitor/core';
import { Calculator } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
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
import type { BinanceKlineInterval } from '@/domain/charts/types';
import type { HttpFetcherPort, SnapshotCachePort } from '@/domain/integrity/ports';
import type { IntegrityStatus } from '@/domain/integrity/types';
import { deriveRollingUpsideTarget } from '@/domain/math/cryptoRisk';
import type { MarketAssetKind } from '@/domain/math/investments';
import { IndexedDbSnapshotCache } from '@/infrastructure/cache/indexedDbCache';
import {
  investmentHistoryCacheKey,
  loadChartSeriesCached,
} from '@/infrastructure/cache/chartHistoryCache';
import { fetchBinanceKlines } from '@/infrastructure/feeds/binanceClient';
import { fetchInvestmentHistory } from '@/infrastructure/feeds/investmentsClient';
import { createCapacitorNativeFetcher } from '@/infrastructure/http/nativeSafeFetch';
import { createSafeFetcher } from '@/infrastructure/http/safeFetch';
import { DashboardHeader } from '@/ui/molecules/DashboardHeader';
import { DashboardTabs, type DashboardTabId } from '@/ui/molecules/DashboardTabs';
import { FailClosedBanner } from '@/ui/molecules/FailClosedBanner';
import { ModalDialog } from '@/ui/molecules/ModalDialog';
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
  const [isSimulatorModalOpen, setIsSimulatorModalOpen] = useState(false);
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

  const inFlightRefreshRef = useRef<Promise<unknown> | null>(null);

  const runDeduplicatedRefresh = useCallback(() => {
    if (inFlightRefreshRef.current !== null) {
      return inFlightRefreshRef.current;
    }
    const promise = refreshAllMarketData(deps).finally(() => {
      if (inFlightRefreshRef.current === promise) {
        inFlightRefreshRef.current = null;
      }
    });
    inFlightRefreshRef.current = promise;
    return promise;
  }, [deps]);

  const runManualRefresh = useCallback(async () => {
    setIsRefreshing(true);
    try {
      await runDeduplicatedRefresh();
    } finally {
      setHasCompletedInitialSync(true);
      setIsRefreshing(false);
    }
  }, [runDeduplicatedRefresh]);

  useEffect(() => {
    let active = true;
    if (autoRefreshOnMount) {
      void runDeduplicatedRefresh().finally(() => {
        if (active) {
          setHasCompletedInitialSync(true);
        }
      });
    }

    const pollId = window.setInterval(() => {
      void runDeduplicatedRefresh();
    }, pollIntervalMs);

    const freshnessId = window.setInterval(() => {
      useIntegrityStore.getState().refreshFreshness(now());
    }, freshnessIntervalMs);

    return () => {
      active = false;
      window.clearInterval(pollId);
      window.clearInterval(freshnessId);
    };
  }, [autoRefreshOnMount, freshnessIntervalMs, now, pollIntervalMs, runDeduplicatedRefresh]);

  const isBootstrapping = !hasCompletedInitialSync;
  const globalSummary = selectGlobalIntegritySummary(integrityState);
  const hasAnyFreshSource = Object.values(integrityState.sources).some(
    (entry) => entry.status === 'FRESH',
  );
  const macroSource = integrityState.sources[MACRO_SOURCE_ID];
  const investmentsSource = integrityState.sources[INVESTMENTS_SOURCE_ID];
  const pixSource = integrityState.sources[PIX_SOURCE_ID];

  const cryptoSources = cryptoState.watchlist
    .map((symbol) => integrityState.sources[cryptoSourceId(symbol)])
    .filter((entry) => entry !== undefined);
  const cryptoCapturedAtMs = cryptoSources.reduce<number | null>((latest, entry) => {
    const ts = entry.snapshot?.capturedAtMs ?? null;
    if (ts === null) return latest;
    return latest === null || ts > latest ? ts : latest;
  }, null);
  const cryptoStatus: IntegrityStatus =
    cryptoSources.length === 0
      ? 'OFFLINE_EMPTY'
      : cryptoSources.every((entry) => entry.status === 'FRESH')
        ? 'FRESH'
        : cryptoSources.some((entry) => entry.status === 'ANOMALY_BLOCKED')
          ? 'ANOMALY_BLOCKED'
          : cryptoSources.some((entry) => entry.status === 'STALE')
            ? 'STALE'
            : cryptoSources.some((entry) => entry.status === 'OFFLINE_FALLBACK')
              ? 'OFFLINE_FALLBACK'
              : 'OFFLINE_EMPTY';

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

  const handleLoadInvestmentHistory = useCallback(
    (kind: MarketAssetKind, symbol: string) =>
      loadChartSeriesCached(investmentHistoryCacheKey(kind, symbol), () =>
        fetchInvestmentHistory(kind, symbol, deps.fetcher),
      ),
    [deps.fetcher],
  );

  const handleLoadCryptoCandles = useCallback(
    (symbol: string, interval: BinanceKlineInterval) =>
      fetchBinanceKlines(symbol, interval, deps.fetcher),
    [deps.fetcher],
  );

  return (
    <div className="flex h-full w-full flex-col overflow-hidden bg-slate-950 text-slate-100">
      <div className="relative mx-auto flex h-full w-full max-w-5xl flex-col gap-3 p-2.5 sm:gap-4 sm:p-6">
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

        <main
          className={`min-h-0 flex-1 overflow-y-auto ${activeTab === 'dollars' ? 'pb-16' : 'pb-4'}`}
        >
          {activeTab === 'dollars' ? (
            <MacroTrafficLightCard
              quotes={macroState.quotes}
              evaluation={macroEvaluation}
              windowDays={macroState.windowDays}
              isLoading={isBootstrapping}
              sourceStatus={macroSource?.status ?? 'OFFLINE_EMPTY'}
              sourceCapturedAtMs={macroSource?.snapshot?.capturedAtMs ?? null}
              onChangeWindowDays={macroState.setWindowDays}
            />
          ) : activeTab === 'investments' ? (
            <InvestmentsSection
              evaluation={investmentsEvaluation}
              tracked={investmentsState.tracked}
              expectedMonthlyDevalPct={investmentsState.expectedMonthlyDevalPct}
              isLoading={isBootstrapping}
              sourceStatus={investmentsSource?.status ?? 'OFFLINE_EMPTY'}
              sourceCapturedAtMs={investmentsSource?.snapshot?.capturedAtMs ?? null}
              onChangeExpectedMonthlyDevalPct={investmentsState.setExpectedMonthlyDevalPct}
              onToggleTrack={investmentsState.toggleSymbol}
              onSaveTracking={investmentsState.upsertTracking}
              onRemoveTracking={investmentsState.removeTracking}
              loadInvestmentHistory={handleLoadInvestmentHistory}
              onOpenManageModal={() => {
                setIsInvestmentsModalOpen(true);
              }}
            />
          ) : activeTab === 'crypto' ? (
            <CryptoWatchlistSection
              items={cryptoItems}
              tracked={cryptoState.tracked}
              fearGreed={cryptoState.fearGreed}
              isLoading={isBootstrapping}
              sourceStatus={cryptoStatus}
              sourceCapturedAtMs={cryptoCapturedAtMs}
              onQuickAddSymbol={handleAddCryptoSymbol}
              onToggleTrack={cryptoState.toggleTracked}
              onSaveTracking={cryptoState.upsertTracking}
              onRemoveTracking={cryptoState.removeTracking}
              loadCryptoCandles={handleLoadCryptoCandles}
              onOpenManageModal={() => {
                setIsCryptoModalOpen(true);
              }}
            />
          ) : (
            <PixBestRateCard
              evaluation={pixEvaluation}
              isLoading={isBootstrapping}
              sourceStatus={pixSource?.status ?? 'OFFLINE_EMPTY'}
              sourceCapturedAtMs={pixSource?.snapshot?.capturedAtMs ?? null}
              onChangeCurrency={pixState.setCurrency}
            />
          )}
        </main>

        {activeTab === 'dollars' ? (
          <button
            type="button"
            aria-label="Abrir simulador"
            onClick={() => {
              setIsSimulatorModalOpen(true);
            }}
            className="absolute right-3 bottom-3 z-30 inline-flex h-10 items-center gap-2 rounded-full border border-slate-700 bg-slate-900 px-4 text-xs font-semibold text-slate-100 shadow-lg shadow-slate-950/80 transition-colors hover:border-emerald-500/50 hover:bg-slate-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-500 sm:right-6 sm:bottom-6"
          >
            <Calculator className="h-4 w-4 shrink-0 text-emerald-400" aria-hidden="true" />
            <span>Simular</span>
          </button>
        ) : null}
      </div>

      <ModalDialog
        isOpen={isSimulatorModalOpen}
        size="lg"
        title="Simulador ¿Tasa o Dólar?"
        onClose={() => {
          setIsSimulatorModalOpen(false);
        }}
      >
        <CarryTradeSimulatorCard
          quotes={macroState.quotes}
          canRecommend={canRecommendMacro}
          bestBankTnaPct={investmentsEvaluation.bestPlazoFijo?.tnaClients ?? null}
          isLoading={isBootstrapping}
          sourceStatus={macroSource?.status ?? 'OFFLINE_EMPTY'}
          sourceCapturedAtMs={macroSource?.snapshot?.capturedAtMs ?? null}
          embedded
          values={simulatorValues}
          onChangeValues={setSimulatorValues}
        />
      </ModalDialog>

      <WatchlistModal
        isOpen={isCryptoModalOpen}
        watchlist={cryptoState.watchlist}
        suggestions={['AVAX', 'ARB', 'OP', 'NEAR', 'ATOM', 'PEPE', 'TRX', 'XLM', 'HBAR', 'POL']}
        onAddSymbol={handleAddCryptoSymbol}
        onRemoveSymbol={handleRemoveCryptoSymbol}
        onClose={() => {
          setIsCryptoModalOpen(false);
        }}
      />

      <WatchlistModal
        isOpen={isInvestmentsModalOpen}
        watchlist={investmentsState.watchlist}
        suggestions={['META', 'AMD', 'NFLX', 'DIS', 'QQQ', 'BABA', 'PAMP', 'BMA', 'AL35', 'GD35']}
        title="Gestionar Inversiones"
        description="Agregá o quitá CEDEARs, acciones argentinas, bonos y letras."
        inputLabel="Ticker (ej. META, YPFD, AL35)"
        placeholder="META"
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
