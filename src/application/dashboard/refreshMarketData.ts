import {
  runWithIntegrity,
  type FetchWithIntegrityOutcome,
} from '@/application/integrity/fetchWithIntegrity';
import { useCryptoStore } from '@/application/stores/useCryptoStore';
import { useIntegrityStore } from '@/application/stores/useIntegrityStore';
import { useInvestmentsStore } from '@/application/stores/useInvestmentsStore';
import { useMacroStore } from '@/application/stores/useMacroStore';
import { usePixStore } from '@/application/stores/usePixStore';
import { normalizeCryptoSymbol, type CryptoMarketSnapshot } from '@/domain/crypto/types';
import type { HttpFetcherPort, SnapshotCachePort } from '@/domain/integrity/ports';
import type { InvestmentsMarketSnapshot } from '@/domain/investments/types';
import type { FxQuoteMap } from '@/domain/macro/types';
import { calculateSpreadPct } from '@/domain/math/macroArbitrage';
import { rankPixProviders } from '@/domain/math/pixArbitrage';
import type { PixProviderQuote } from '@/domain/pix/types';
import { fetchBinanceCryptoSnapshot } from '@/infrastructure/feeds/binanceClient';
import { fetchComparaPixQuotes } from '@/infrastructure/feeds/comparaPixClient';
import { fetchDolarApiQuotes, fetchMacroGapHistory } from '@/infrastructure/feeds/dolarApiClient';
import { fetchInvestmentsSnapshot } from '@/infrastructure/feeds/investmentsClient';

export const MACRO_SOURCE_ID = 'macro:dolarapi';
export const INVESTMENTS_SOURCE_ID = 'investments:market';
export const PIX_SOURCE_ID = 'pix:comparapix';
export const cryptoSourceId = (symbol: string): string => `crypto:${normalizeCryptoSymbol(symbol)}`;

export interface RefreshMarketDataDeps {
  readonly fetcher: HttpFetcherPort;
  readonly pixFetcher?: HttpFetcherPort;
  readonly cache: SnapshotCachePort;
  readonly now?: () => number;
  readonly timeoutMs?: number;
  readonly staleThresholdMs?: number;
}

export interface RefreshAllMarketDataOutcome {
  readonly macro: FetchWithIntegrityOutcome<FxQuoteMap>;
  readonly investments: FetchWithIntegrityOutcome<InvestmentsMarketSnapshot>;
  readonly pix: FetchWithIntegrityOutcome<readonly PixProviderQuote[]>;
  readonly crypto: readonly FetchWithIntegrityOutcome<CryptoMarketSnapshot>[];
}

function extractRepresentativeInvestmentRate(snapshot: InvestmentsMarketSnapshot): number {
  const bestPf = snapshot.plazoFijoRates[0]?.tnaClients;
  if (bestPf !== undefined && Number.isFinite(bestPf) && bestPf > 0) {
    return bestPf;
  }
  const firstCedear = snapshot.cedears[0]?.price;
  if (firstCedear !== undefined && Number.isFinite(firstCedear) && firstCedear > 0) {
    return firstCedear;
  }
  const firstBond = snapshot.bonds[0]?.price;
  if (firstBond !== undefined && Number.isFinite(firstBond) && firstBond > 0) {
    return firstBond;
  }
  return Number.NaN;
}

function extractRepresentativePixRate(providers: readonly PixProviderQuote[]): number {
  const arsRanking = rankPixProviders(providers, 'ARS');
  if (arsRanking.status === 'READY') {
    return arsRanking.cheapest.rate;
  }
  const usdRanking = rankPixProviders(providers, 'USD');
  if (usdRanking.status === 'READY') {
    return usdRanking.cheapest.rate;
  }
  const usdtRanking = rankPixProviders(providers, 'USDT');
  if (usdtRanking.status === 'READY') {
    return usdtRanking.cheapest.rate;
  }
  return Number.NaN;
}

export async function refreshMacroFeed(
  deps: RefreshMarketDataDeps,
): Promise<FetchWithIntegrityOutcome<FxQuoteMap>> {
  const baseline = useIntegrityStore.getState().baselines[MACRO_SOURCE_ID] ?? [];
  const shouldHydrateHistory = !useMacroStore.getState().hasHydratedHistory;

  const [outcome, historyResult] = await Promise.all([
    runWithIntegrity<FxQuoteMap>({
      sourceId: MACRO_SOURCE_ID,
      fetchData: () => fetchDolarApiQuotes(deps.fetcher, deps.timeoutMs),
      extractPrice: (quotes) => quotes.MEP.ask,
      baseline,
      cache: deps.cache,
      ...(deps.now !== undefined ? { now: deps.now } : {}),
      ...(deps.staleThresholdMs !== undefined ? { staleThresholdMs: deps.staleThresholdMs } : {}),
    }),
    shouldHydrateHistory
      ? fetchMacroGapHistory(deps.fetcher, {
          ...(deps.timeoutMs !== undefined ? { timeoutMs: deps.timeoutMs } : {}),
        })
      : Promise.resolve(null),
  ]);

  useIntegrityStore.getState().recordOutcome(outcome.state, outcome.acceptedTick);

  if (historyResult !== null && historyResult.ok) {
    useMacroStore
      .getState()
      .setGapHistory(historyResult.data.blueGaps, historyResult.data.criptoGaps);
  }

  if (outcome.state.snapshot !== null) {
    const quotes = outcome.state.snapshot.data;
    useMacroStore.getState().setQuotes(quotes);

    if (outcome.state.status === 'FRESH') {
      const blueGap = calculateSpreadPct(quotes.BLUE.ask, quotes.MEP.ask);
      const criptoGap = calculateSpreadPct(quotes.CRIPTO.ask, quotes.MEP.ask);
      if (blueGap !== null && criptoGap !== null) {
        useMacroStore.getState().syncLiveGapSample(blueGap, criptoGap);
      }
    }
  }

  return outcome;
}

export async function refreshCryptoSymbol(
  rawSymbol: string,
  deps: RefreshMarketDataDeps,
): Promise<FetchWithIntegrityOutcome<CryptoMarketSnapshot>> {
  const symbol = normalizeCryptoSymbol(rawSymbol);
  const sourceId = cryptoSourceId(symbol);
  const baseline = useIntegrityStore.getState().baselines[sourceId] ?? [];
  const previousOpenInterest = useCryptoStore.getState().snapshots[symbol]?.openInterest;

  const outcome = await runWithIntegrity<CryptoMarketSnapshot>({
    sourceId,
    fetchData: () =>
      fetchBinanceCryptoSnapshot(symbol, deps.fetcher, {
        ...(previousOpenInterest !== undefined ? { previousOpenInterest } : {}),
        ...(deps.timeoutMs !== undefined ? { timeoutMs: deps.timeoutMs } : {}),
      }),
    extractPrice: (snapshot) => snapshot.markPrice,
    baseline,
    cache: deps.cache,
    ...(deps.now !== undefined ? { now: deps.now } : {}),
    ...(deps.staleThresholdMs !== undefined ? { staleThresholdMs: deps.staleThresholdMs } : {}),
  });

  useIntegrityStore.getState().recordOutcome(outcome.state, outcome.acceptedTick);

  if (outcome.state.snapshot !== null) {
    useCryptoStore.getState().setSnapshot(outcome.state.snapshot.data);
  }

  return outcome;
}

export async function refreshPixFeed(
  deps: RefreshMarketDataDeps,
): Promise<FetchWithIntegrityOutcome<readonly PixProviderQuote[]>> {
  const baseline = useIntegrityStore.getState().baselines[PIX_SOURCE_ID] ?? [];

  const outcome = await runWithIntegrity<readonly PixProviderQuote[]>({
    sourceId: PIX_SOURCE_ID,
    fetchData: () => fetchComparaPixQuotes(deps.pixFetcher ?? deps.fetcher, deps.timeoutMs),
    extractPrice: extractRepresentativePixRate,
    baseline,
    cache: deps.cache,
    ...(deps.now !== undefined ? { now: deps.now } : {}),
    ...(deps.staleThresholdMs !== undefined ? { staleThresholdMs: deps.staleThresholdMs } : {}),
  });

  useIntegrityStore.getState().recordOutcome(outcome.state, outcome.acceptedTick);

  if (outcome.state.snapshot !== null) {
    usePixStore.getState().setProviders(outcome.state.snapshot.data);
  }

  return outcome;
}

export async function refreshInvestmentsFeed(
  deps: RefreshMarketDataDeps,
): Promise<FetchWithIntegrityOutcome<InvestmentsMarketSnapshot>> {
  const baseline = useIntegrityStore.getState().baselines[INVESTMENTS_SOURCE_ID] ?? [];

  const outcome = await runWithIntegrity<InvestmentsMarketSnapshot>({
    sourceId: INVESTMENTS_SOURCE_ID,
    fetchData: () =>
      fetchInvestmentsSnapshot(deps.fetcher, {
        ...(deps.timeoutMs !== undefined ? { timeoutMs: deps.timeoutMs } : {}),
        ...(deps.now !== undefined ? { now: deps.now } : {}),
      }),
    extractPrice: extractRepresentativeInvestmentRate,
    baseline,
    cache: deps.cache,
    ...(deps.now !== undefined ? { now: deps.now } : {}),
    ...(deps.staleThresholdMs !== undefined ? { staleThresholdMs: deps.staleThresholdMs } : {}),
  });

  useIntegrityStore.getState().recordOutcome(outcome.state, outcome.acceptedTick);

  if (outcome.state.snapshot !== null) {
    useInvestmentsStore.getState().setSnapshot(outcome.state.snapshot.data);
  }

  return outcome;
}

export async function refreshAllMarketData(
  deps: RefreshMarketDataDeps,
): Promise<RefreshAllMarketDataOutcome> {
  const watchlist = [...useCryptoStore.getState().watchlist];

  const [macro, investments, pix, crypto] = await Promise.all([
    refreshMacroFeed(deps),
    refreshInvestmentsFeed(deps),
    refreshPixFeed(deps),
    Promise.all(watchlist.map((symbol) => refreshCryptoSymbol(symbol, deps))),
  ]);

  return { macro, investments, pix, crypto };
}
