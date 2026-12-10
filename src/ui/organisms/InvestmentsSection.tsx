import {
  AlertTriangle,
  Bookmark,
  CheckCircle2,
  ChevronDown,
  ExternalLink,
  Landmark,
  MinusCircle,
  Search,
  ShieldAlert,
  SlidersHorizontal,
  TrendingUp,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import type {
  InvestmentTrackingDraft,
  InvestmentTrackingEntry,
} from '@/application/stores/useInvestmentsStore';
import type { IntegrityStatus } from '@/domain/integrity/types';
import type {
  EvaluatedInvestmentAsset,
  InvestmentsSignalEvaluation,
  MarketAssetQuote,
} from '@/domain/investments/types';
import {
  evaluateCryptoTracking,
  summarizeCryptoPortfolio,
  type CryptoPositionMetrics,
} from '@/domain/math/cryptoTracking';
import { tnaToEffectiveMonthlyRate, tnaToTeaPct } from '@/domain/math/investments';
import { Button } from '@/ui/atoms/Button';
import { StatusPill } from '@/ui/atoms/StatusPill';
import { formatSignedRatioPct } from '@/ui/formatters/cryptoDisplay';
import {
  formatInvestmentAmount,
  formatInvestmentSignedAmount,
  resolveInvestmentCurrency,
} from '@/ui/formatters/investmentDisplay';
import { InvestmentAssetRow } from '@/ui/molecules/InvestmentAssetRow';
import { SourceAttributionFooter } from '@/ui/molecules/SourceAttributionFooter';
import {
  InvestmentDetailSheet,
  type InvestmentHistoryLoader,
} from '@/ui/organisms/InvestmentDetailSheet';
import { InvestmentTrackingModal } from '@/ui/organisms/InvestmentTrackingModal';

export type InvestmentCategoryTab = 'tracking' | 'cedears' | 'stocks' | 'bonds' | 'plazofijo';
export type SignalFilter = 'ALL' | 'OPPORTUNITY' | 'TREND_UP';

export interface InvestmentsSectionProps {
  readonly evaluation: InvestmentsSignalEvaluation;
  readonly tracked?: Readonly<Record<string, InvestmentTrackingEntry>>;
  /** Legacy alias for tracked symbols. */
  readonly watchlist?: readonly string[];
  readonly expectedMonthlyDevalPct: number;
  readonly isLoading?: boolean;
  readonly sourceStatus?: IntegrityStatus;
  readonly sourceCapturedAtMs?: number | null;
  readonly onChangeExpectedMonthlyDevalPct: (pct: number) => void;
  readonly onToggleTrack?: (symbol: string) => void;
  /** Legacy alias for `onToggleTrack`. */
  readonly onToggleFavorite?: (symbol: string) => void;
  readonly onSaveTracking?: (draft: InvestmentTrackingDraft) => void;
  readonly onRemoveTracking?: (symbol: string) => void;
  readonly loadInvestmentHistory?: InvestmentHistoryLoader;
  readonly onOpenManageModal: () => void;
}

const DEVAL_PRESETS: readonly { readonly label: string; readonly value: number }[] = [
  { label: '1% mes', value: 1 },
  { label: '2% mes', value: 2 },
  { label: '4% mes', value: 4 },
];

const SIGNAL_FILTERS: readonly { readonly id: SignalFilter; readonly label: string }[] = [
  { id: 'ALL', label: 'Todas' },
  { id: 'OPPORTUNITY', label: 'Buen punto' },
  { id: 'TREND_UP', label: 'Alcista' },
];

const INITIAL_PAGE_SIZE = 12;
const PAGE_INCREMENT = 24;

function isSafeHttpsUrl(url: string | null): url is string {
  return url !== null && url.startsWith('https://');
}

function assetKey(asset: EvaluatedInvestmentAsset): string {
  return `${asset.quote.kind}:${asset.quote.symbol}`;
}

export function InvestmentsSection({
  evaluation,
  tracked,
  watchlist = [],
  expectedMonthlyDevalPct,
  isLoading = false,
  sourceStatus,
  sourceCapturedAtMs = null,
  onChangeExpectedMonthlyDevalPct,
  onToggleTrack,
  onToggleFavorite,
  onSaveTracking,
  onRemoveTracking,
  loadInvestmentHistory,
  onOpenManageModal,
}: InvestmentsSectionProps) {
  const [category, setCategory] = useState<InvestmentCategoryTab>('tracking');
  const [searchQuery, setSearchQuery] = useState('');
  const [signalFilter, setSignalFilter] = useState<SignalFilter>('ALL');
  const [visibleLimit, setVisibleLimit] = useState(INITIAL_PAGE_SIZE);
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [editingQuote, setEditingQuote] = useState<MarketAssetQuote | null>(null);

  const handleToggleTrack = onToggleTrack ?? onToggleFavorite;

  const trackedMap = useMemo<Readonly<Record<string, InvestmentTrackingEntry>>>(() => {
    if (tracked !== undefined) {
      const normalized: Record<string, InvestmentTrackingEntry> = {};
      for (const [rawSym, entry] of Object.entries(tracked)) {
        const sym = rawSym.trim().toUpperCase();
        if (sym.length > 0) {
          normalized[sym] = { ...entry, symbol: sym };
        }
      }
      return normalized;
    }
    const fallback: Record<string, InvestmentTrackingEntry> = {};
    for (const rawSym of watchlist) {
      const sym = rawSym.trim().toUpperCase();
      if (sym.length > 0) {
        fallback[sym] = { symbol: sym, updatedAtMs: 0 };
      }
    }
    return fallback;
  }, [tracked, watchlist]);

  const trackedAssets = useMemo<readonly EvaluatedInvestmentAsset[]>(
    () => [...evaluation.cedears, ...evaluation.stocks, ...evaluation.bonds, ...evaluation.notes],
    [evaluation.bonds, evaluation.cedears, evaluation.notes, evaluation.stocks],
  );

  const fullMarketCatalog = useMemo<readonly EvaluatedInvestmentAsset[]>(() => {
    const seen = new Set<string>();
    const combined: EvaluatedInvestmentAsset[] = [];
    for (const item of [
      ...evaluation.allCedears,
      ...evaluation.allStocks,
      ...evaluation.allBondsAndNotes,
    ]) {
      const key = `${item.quote.kind}:${item.quote.symbol}`;
      if (!seen.has(key)) {
        seen.add(key);
        combined.push(item);
      }
    }
    return combined;
  }, [evaluation.allBondsAndNotes, evaluation.allCedears, evaluation.allStocks]);

  const { metricsBySymbol, arsSummary, usdSummary, totalTriggeredAlerts } = useMemo(() => {
    const priceBySym: Record<string, number> = {};
    const currencyBySym: Record<string, 'ARS' | 'USD'> = {};

    for (const asset of [...fullMarketCatalog, ...trackedAssets]) {
      const sym = asset.quote.symbol.trim().toUpperCase();
      if (Number.isFinite(asset.quote.price) && asset.quote.price > 0) {
        priceBySym[sym] = asset.quote.price;
      }
      currencyBySym[sym] = resolveInvestmentCurrency(sym, asset.quote.kind);
    }

    const metrics: Record<string, CryptoPositionMetrics | null> = {};
    const arsEntries: InvestmentTrackingEntry[] = [];
    const usdEntries: InvestmentTrackingEntry[] = [];

    for (const [sym, entry] of Object.entries(trackedMap)) {
      const price = priceBySym[sym];
      metrics[sym] = price !== undefined ? evaluateCryptoTracking(entry, price) : null;
      if (currencyBySym[sym] === 'USD') {
        usdEntries.push(entry);
      } else {
        arsEntries.push(entry);
      }
    }

    const ars = summarizeCryptoPortfolio(arsEntries, priceBySym);
    const usd = summarizeCryptoPortfolio(usdEntries, priceBySym);

    return {
      metricsBySymbol: metrics,
      arsSummary: ars,
      usdSummary: usd,
      totalTriggeredAlerts: ars.triggeredAlertsCount + usd.triggeredAlertsCount,
    };
  }, [fullMarketCatalog, trackedAssets, trackedMap]);

  const normalizedQuery = searchQuery.trim().toUpperCase();

  const filteredAssets = useMemo<readonly EvaluatedInvestmentAsset[]>(() => {
    const baseList: readonly EvaluatedInvestmentAsset[] =
      normalizedQuery.length > 0
        ? fullMarketCatalog
        : category === 'tracking'
          ? trackedAssets
          : category === 'cedears'
            ? evaluation.allCedears
            : category === 'stocks'
              ? evaluation.allStocks
              : evaluation.allBondsAndNotes;

    return baseList.filter((item) => {
      if (normalizedQuery.length > 0 && !item.quote.symbol.includes(normalizedQuery)) {
        return false;
      }
      if (signalFilter !== 'ALL' && item.evaluation.signal !== signalFilter) {
        return false;
      }
      return true;
    });
  }, [
    category,
    evaluation.allBondsAndNotes,
    evaluation.allCedears,
    evaluation.allStocks,
    fullMarketCatalog,
    normalizedQuery,
    signalFilter,
    trackedAssets,
  ]);

  const filteredBanks = useMemo(() => {
    if (normalizedQuery.length === 0) {
      return evaluation.allPlazoFijoRates;
    }
    return evaluation.allPlazoFijoRates.filter((bank) =>
      bank.entity.toUpperCase().includes(normalizedQuery),
    );
  }, [evaluation.allPlazoFijoRates, normalizedQuery]);

  const visibleAssets = filteredAssets.slice(0, visibleLimit);
  const remainingAssets = Math.max(0, filteredAssets.length - visibleAssets.length);

  // Resolved on every render so the open detail keeps showing live quotes.
  const selectedAsset = useMemo<EvaluatedInvestmentAsset | null>(() => {
    if (selectedKey === null) {
      return null;
    }
    return (
      fullMarketCatalog.find((item) => assetKey(item) === selectedKey) ??
      trackedAssets.find((item) => assetKey(item) === selectedKey) ??
      null
    );
  }, [fullMarketCatalog, selectedKey, trackedAssets]);

  const handleSelectAsset = useCallback((asset: EvaluatedInvestmentAsset) => {
    setSelectedKey(assetKey(asset));
  }, []);
  const handlePrefetchAsset = useCallback(
    (asset: EvaluatedInvestmentAsset) => {
      if (loadInvestmentHistory !== undefined && asset.quote.kind !== 'LECAP') {
        void loadInvestmentHistory(asset.quote.kind, asset.quote.symbol);
      }
    },
    [loadInvestmentHistory],
  );
  const handleCloseDetail = useCallback(() => {
    setSelectedKey(null);
  }, []);
  const handleConfigureTracking = useCallback((asset: EvaluatedInvestmentAsset) => {
    setEditingQuote(asset.quote);
  }, []);
  const handleCloseTrackingModal = useCallback(() => {
    setEditingQuote(null);
  }, []);

  // Warm the top 4 tracked investment histories in the background so opening them is instant
  useEffect(() => {
    if (loadInvestmentHistory === undefined || trackedAssets.length === 0) {
      return;
    }
    const candidates = trackedAssets.filter((item) => item.quote.kind !== 'LECAP').slice(0, 4);
    for (const item of candidates) {
      void loadInvestmentHistory(item.quote.kind, item.quote.symbol);
    }
  }, [loadInvestmentHistory, trackedAssets]);

  const handleSelectCategory = (next: InvestmentCategoryTab) => {
    setCategory(next);
    setVisibleLimit(INITIAL_PAGE_SIZE);
  };

  const hasArsSummary = arsSummary.positionedCount > 0 || arsSummary.totalCurrentValueUsd > 0;
  const hasUsdSummary = usdSummary.positionedCount > 0 || usdSummary.totalCurrentValueUsd > 0;
  const showPortfolioSummary =
    category === 'tracking' &&
    normalizedQuery.length === 0 &&
    (hasArsSummary || hasUsdSummary || totalTriggeredAlerts > 0);

  return (
    <div className="space-y-4">
      <section
        aria-label="Renta Fija y Tasas"
        className="h-fit space-y-3.5 rounded-2xl border border-slate-800 bg-slate-900/75 p-4 sm:p-5"
      >
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2.5">
            <span
              aria-hidden="true"
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-emerald-500/30 bg-emerald-500/12 text-emerald-400"
            >
              <Landmark className="h-4 w-4" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <h2 className="text-sm font-semibold text-slate-100 sm:text-base">
                Plazo Fijo y Renta Fija
              </h2>
              <p className="text-xs text-slate-400">
                ¿Conviene dejar pesos a tasa o cubrirse en dólar?
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            {DEVAL_PRESETS.map((preset) => (
              <Button
                key={preset.value}
                variant={expectedMonthlyDevalPct === preset.value ? 'primary' : 'secondary'}
                size="sm"
                aria-pressed={expectedMonthlyDevalPct === preset.value}
                onClick={() => {
                  onChangeExpectedMonthlyDevalPct(preset.value);
                }}
              >
                {preset.label}
              </Button>
            ))}
          </div>
        </div>

        {isLoading && !evaluation.canRecommend ? (
          <p className="rounded-xl border border-slate-800 bg-slate-950/60 p-3 text-xs text-slate-400">
            Sincronizando tasas y mercado...
          </p>
        ) : !evaluation.canRecommend ? (
          <div className="space-y-2 rounded-xl border border-rose-800/60 bg-rose-950/30 p-3.5">
            <StatusPill tone="danger" icon={ShieldAlert}>
              Bloqueado por integridad
            </StatusPill>
            <p className="text-xs text-rose-200">
              Sin cotizaciones verificadas de tasas y mercado todavía.
            </p>
          </div>
        ) : evaluation.bestPlazoFijo !== null &&
          evaluation.fixedIncomeEvaluation?.status === 'READY' ? (
          <div className="space-y-3 rounded-xl border border-slate-800/90 bg-slate-950/80 p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <span className="block text-[10px] font-medium tracking-wider text-slate-400 uppercase">
                  Mejor tasa bancaria hoy
                </span>
                <span className="text-sm font-semibold text-slate-100">
                  {evaluation.bestPlazoFijo.entity}
                </span>
              </div>
              {evaluation.fixedIncomeEvaluation.verdict === 'FAVORS_RATE' ? (
                <StatusPill tone="success" icon={CheckCircle2}>
                  Conviene Tasa
                </StatusPill>
              ) : evaluation.fixedIncomeEvaluation.verdict === 'FAVORS_DOLLAR' ? (
                <StatusPill tone="warning" icon={AlertTriangle}>
                  Conviene Dólar
                </StatusPill>
              ) : (
                <StatusPill tone="neutral" icon={MinusCircle}>
                  Empate
                </StatusPill>
              )}
            </div>

            <div className="grid grid-cols-3 gap-2 border-t border-slate-800/80 pt-2.5 text-xs">
              <div>
                <span className="block text-[10px] text-slate-500 uppercase">TNA</span>
                <span className="font-mono font-bold text-emerald-400 tabular-nums">
                  {evaluation.fixedIncomeEvaluation.tnaPct.toFixed(1)}%
                </span>
              </div>
              <div>
                <span className="block text-[10px] text-slate-500 uppercase">TEA</span>
                <span className="font-mono font-semibold text-slate-200 tabular-nums">
                  {evaluation.fixedIncomeEvaluation.teaPct.toFixed(1)}%
                </span>
              </div>
              <div>
                <span className="block text-[10px] text-slate-500 uppercase">Mensual</span>
                <span className="font-mono font-semibold text-slate-200 tabular-nums">
                  {evaluation.fixedIncomeEvaluation.monthlyYieldPct.toFixed(2)}%
                </span>
              </div>
            </div>

            <p className="border-t border-slate-800/80 pt-2 text-xs text-slate-300">
              {evaluation.fixedIncomeEvaluation.plainSummary}
            </p>
          </div>
        ) : (
          <p className="rounded-xl border border-slate-800 bg-slate-950/60 p-3 text-xs text-slate-400">
            Sin tasas de Plazo Fijo disponibles en este momento.
          </p>
        )}
      </section>

      <section
        aria-label="Mercado de Inversiones"
        className="h-fit space-y-3.5 rounded-2xl border border-slate-800 bg-slate-900/75 p-4 sm:p-5"
      >
        <div className="flex items-start justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2.5">
            <span
              aria-hidden="true"
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-sky-500/30 bg-sky-500/12 text-sky-400"
            >
              <TrendingUp className="h-4 w-4" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <h2 className="text-sm font-semibold text-slate-100 sm:text-base">
                Mercado de Inversiones
              </h2>
              <p className="text-xs text-slate-400">
                CEDEARs, Acciones AR, Bonos, LECAPs y todos los bancos
              </p>
            </div>
          </div>
          <Button variant="secondary" size="sm" onClick={onOpenManageModal}>
            <SlidersHorizontal className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>Gestionar</span>
          </Button>
        </div>

        <div className="relative">
          <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto py-1 pr-6 touch-pan-x">
            {(
              [
                { id: 'tracking', label: 'Seguimiento', count: trackedAssets.length },
                { id: 'cedears', label: 'CEDEARs', count: evaluation.allCedears.length },
                { id: 'stocks', label: 'Acciones AR', count: evaluation.allStocks.length },
                {
                  id: 'bonds',
                  label: 'Bonos y Letras',
                  count: evaluation.allBondsAndNotes.length,
                },
                {
                  id: 'plazofijo',
                  label: 'Bancos PF',
                  count: evaluation.allPlazoFijoRates.length,
                },
              ] as const
            ).map((item) => (
              <Button
                key={item.id}
                variant={category === item.id ? 'primary' : 'secondary'}
                size="sm"
                aria-pressed={category === item.id}
                onClick={() => {
                  handleSelectCategory(item.id);
                }}
              >
                {item.id === 'tracking' ? (
                  <Bookmark
                    className={`h-3.5 w-3.5 shrink-0 ${category === 'tracking' ? 'fill-current' : 'text-amber-400'}`}
                    aria-hidden="true"
                  />
                ) : null}
                <span>{item.label}</span>
                {item.count > 0 ? (
                  <span className="font-mono text-[10px] opacity-80">({item.count})</span>
                ) : null}
                {item.id === 'tracking' && totalTriggeredAlerts > 0 ? (
                  <span className="inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-emerald-500/25 px-1 font-mono text-[10px] font-bold text-emerald-300">
                    {totalTriggeredAlerts}
                  </span>
                ) : null}
              </Button>
            ))}
          </div>
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 right-0 w-8 bg-gradient-to-l from-slate-900 to-transparent"
          />
        </div>

        {showPortfolioSummary ? (
          <div className="space-y-2.5 rounded-xl border border-slate-800/90 bg-slate-950/75 p-3 text-xs">
            {hasArsSummary ? (
              <div className="grid grid-cols-2 gap-2.5">
                {arsSummary.totalCurrentValueUsd > 0 ? (
                  <div>
                    <span className="block text-[10px] tracking-wider text-slate-500 uppercase">
                      En seguimiento (ARS)
                    </span>
                    <span className="font-mono text-sm font-bold text-slate-100 tabular-nums">
                      {formatInvestmentAmount(arsSummary.totalCurrentValueUsd, 'ARS')}
                    </span>
                  </div>
                ) : null}
                {arsSummary.positionedCount > 0 && arsSummary.totalPnlPct !== null ? (
                  <div>
                    <span className="block text-[10px] tracking-wider text-slate-500 uppercase">
                      P&amp;L (ARS)
                    </span>
                    <span
                      className={`font-mono text-sm font-bold tabular-nums ${
                        arsSummary.totalPnlUsd >= 0 ? 'text-emerald-400' : 'text-rose-400'
                      }`}
                    >
                      {formatInvestmentSignedAmount(arsSummary.totalPnlUsd, 'ARS')} (
                      {formatSignedRatioPct(arsSummary.totalPnlPct)})
                    </span>
                  </div>
                ) : null}
              </div>
            ) : null}

            {hasUsdSummary ? (
              <div
                className={`grid grid-cols-2 gap-2.5 ${hasArsSummary ? 'border-t border-slate-800/80 pt-2' : ''}`}
              >
                {usdSummary.totalCurrentValueUsd > 0 ? (
                  <div>
                    <span className="block text-[10px] tracking-wider text-slate-500 uppercase">
                      En seguimiento (USD)
                    </span>
                    <span className="font-mono text-sm font-bold text-slate-100 tabular-nums">
                      {formatInvestmentAmount(usdSummary.totalCurrentValueUsd, 'USD')}
                    </span>
                  </div>
                ) : null}
                {usdSummary.positionedCount > 0 && usdSummary.totalPnlPct !== null ? (
                  <div>
                    <span className="block text-[10px] tracking-wider text-slate-500 uppercase">
                      P&amp;L (USD)
                    </span>
                    <span
                      className={`font-mono text-sm font-bold tabular-nums ${
                        usdSummary.totalPnlUsd >= 0 ? 'text-emerald-400' : 'text-rose-400'
                      }`}
                    >
                      {formatInvestmentSignedAmount(usdSummary.totalPnlUsd, 'USD')} (
                      {formatSignedRatioPct(usdSummary.totalPnlPct)})
                    </span>
                  </div>
                ) : null}
              </div>
            ) : null}

            {totalTriggeredAlerts > 0 ? (
              <div className="flex items-center gap-1.5 border-t border-slate-800/80 pt-2 text-[11px] font-medium text-amber-300">
                <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>
                  {totalTriggeredAlerts === 1
                    ? '1 alerta de precio alcanzada'
                    : `${String(totalTriggeredAlerts)} alertas de precio alcanzadas`}
                </span>
              </div>
            ) : null}
          </div>
        ) : null}

        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <Search
              className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-500"
              aria-hidden="true"
            />
            <input
              type="search"
              aria-label="Buscar inversión"
              placeholder={
                category === 'plazofijo'
                  ? 'Buscar banco (ej. Macro, Nación, Galicia)...'
                  : 'Buscar en todo el mercado (ej. NVDA, SONY, YPFD, KO, AL30)...'
              }
              value={searchQuery}
              onChange={(event) => {
                setSearchQuery(event.target.value);
                setVisibleLimit(INITIAL_PAGE_SIZE);
              }}
              className="h-10 w-full rounded-lg border border-slate-800 bg-slate-950/90 pr-3 pl-9 text-xs text-slate-100 placeholder:text-slate-500 focus:border-sky-500 focus:outline-none"
            />
          </div>

          {category !== 'plazofijo' ? (
            <div className="flex items-center gap-1.5">
              {SIGNAL_FILTERS.map((filter) => (
                <Button
                  key={filter.id}
                  variant={signalFilter === filter.id ? 'primary' : 'secondary'}
                  size="sm"
                  aria-pressed={signalFilter === filter.id}
                  onClick={() => {
                    setSignalFilter(filter.id);
                    setVisibleLimit(INITIAL_PAGE_SIZE);
                  }}
                >
                  {filter.label}
                </Button>
              ))}
            </div>
          ) : null}
        </div>

        {category === 'plazofijo' && normalizedQuery.length === 0 ? (
          filteredBanks.length > 0 ? (
            <div className="space-y-2">
              {filteredBanks.map((bank, idx) => {
                const tea = tnaToTeaPct(bank.tnaClients);
                const monthly = tnaToEffectiveMonthlyRate(bank.tnaClients);
                return (
                  <article
                    key={bank.entity}
                    className={`flex items-center justify-between gap-2.5 rounded-xl border bg-slate-950/85 px-3 py-2.5 ${
                      idx === 0 ? 'border-emerald-700/50' : 'border-slate-800/90'
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span
                        className={`inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border font-mono text-xs font-bold tabular-nums ${
                          idx === 0
                            ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                            : 'border-slate-800 bg-slate-900 text-slate-400'
                        }`}
                      >
                        #{idx + 1}
                      </span>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="truncate text-sm font-semibold text-slate-100">
                            {bank.entity}
                          </span>
                          {isSafeHttpsUrl(bank.url) ? (
                            <a
                              href={bank.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              aria-label={`Abrir ${bank.entity}`}
                              className="inline-flex shrink-0 items-center text-sky-400 hover:text-sky-300"
                            >
                              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                            </a>
                          ) : null}
                        </div>
                        <span className="font-mono text-[11px] text-slate-400 tabular-nums">
                          {monthly !== null ? `${monthly.toFixed(2)}%/mes` : '--'} · TEA{' '}
                          {tea !== null ? `${tea.toFixed(1)}%` : '--'}
                        </span>
                      </div>
                    </div>
                    <span
                      className={`shrink-0 font-mono text-sm font-bold tabular-nums ${
                        idx === 0 ? 'text-emerald-400' : 'text-slate-100'
                      }`}
                    >
                      {bank.tnaClients.toFixed(1)}% TNA
                    </span>
                  </article>
                );
              })}
            </div>
          ) : (
            <p className="rounded-xl border border-slate-800 bg-slate-950/60 p-3 text-xs text-slate-400">
              Sin tasas bancarias disponibles todavía.
            </p>
          )
        ) : visibleAssets.length > 0 ? (
          <div className="space-y-3">
            <div className="divide-y divide-slate-800/80 overflow-hidden rounded-xl border border-slate-800/90 bg-slate-950/70">
              {visibleAssets.map((asset) => {
                const sym = asset.quote.symbol.trim().toUpperCase();
                const entry = trackedMap[sym] ?? null;
                const metrics = metricsBySymbol[sym] ?? null;
                return (
                  <InvestmentAssetRow
                    key={assetKey(asset)}
                    asset={asset}
                    isTracked={entry !== null}
                    trackingEntry={entry}
                    trackingMetrics={metrics}
                    showTrackingDetails={category === 'tracking' && normalizedQuery.length === 0}
                    onSelect={handleSelectAsset}
                    onPrefetch={handlePrefetchAsset}
                    {...(handleToggleTrack !== undefined
                      ? { onToggleTrack: handleToggleTrack }
                      : {})}
                    {...(onSaveTracking !== undefined
                      ? { onConfigureTracking: handleConfigureTracking }
                      : {})}
                  />
                );
              })}
            </div>
            {remainingAssets > 0 ? (
              <Button
                variant="ghost"
                size="sm"
                fullWidth
                onClick={() => {
                  setVisibleLimit((prev) => prev + PAGE_INCREMENT);
                }}
              >
                <ChevronDown className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Ver más ({remainingAssets})</span>
              </Button>
            ) : null}
          </div>
        ) : (
          <p className="rounded-xl border border-slate-800 bg-slate-950/60 p-3 text-xs text-slate-400">
            {isLoading
              ? 'Sincronizando mercado...'
              : normalizedQuery.length > 0
                ? `No encontramos "${normalizedQuery}" con los filtros activos.`
                : category === 'tracking'
                  ? 'Todavía no tenés activos en seguimiento. Tocá el marcador en cualquier CEDEAR, acción o bono para seguirlo acá.'
                  : 'Sin activos disponibles para esta categoría todavía.'}
          </p>
        )}

        <SourceAttributionFooter
          sources={[
            { name: 'ArgentinaDatos (BCRA)', url: 'https://argentinadatos.com' },
            { name: 'Data912 (BYMA)', url: 'https://data912.com' },
          ]}
          status={sourceStatus ?? (evaluation.canRecommend ? 'FRESH' : 'OFFLINE_EMPTY')}
          capturedAtMs={sourceCapturedAtMs}
          isSyncing={isLoading}
        />
      </section>

      <InvestmentDetailSheet
        asset={selectedAsset}
        isTracked={
          selectedAsset !== null &&
          trackedMap[selectedAsset.quote.symbol.trim().toUpperCase()] !== undefined
        }
        trackingEntry={
          selectedAsset !== null
            ? (trackedMap[selectedAsset.quote.symbol.trim().toUpperCase()] ?? null)
            : null
        }
        onClose={handleCloseDetail}
        {...(loadInvestmentHistory !== undefined ? { loadHistory: loadInvestmentHistory } : {})}
        {...(handleToggleTrack !== undefined ? { onToggleTrack: handleToggleTrack } : {})}
        {...(onSaveTracking !== undefined
          ? {
              onConfigureTracking: (asset) => {
                setSelectedKey(null);
                handleConfigureTracking(asset);
              },
            }
          : {})}
      />

      {onSaveTracking !== undefined ? (
        <InvestmentTrackingModal
          quote={editingQuote}
          existingEntry={
            editingQuote !== null
              ? (trackedMap[editingQuote.symbol.trim().toUpperCase()] ?? null)
              : null
          }
          onSave={onSaveTracking}
          {...(onRemoveTracking !== undefined ? { onRemove: onRemoveTracking } : {})}
          onClose={handleCloseTrackingModal}
        />
      ) : null}
    </div>
  );
}
