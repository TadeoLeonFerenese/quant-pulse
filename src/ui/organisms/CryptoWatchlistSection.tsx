import {
  AlertTriangle,
  Bookmark,
  ChevronDown,
  Coins,
  Plus,
  Search,
  SlidersHorizontal,
} from 'lucide-react';
import { useCallback, useMemo, useState } from 'react';
import type { CryptoTrackingDraft } from '@/application/stores/useCryptoStore';
import type { CryptoFearGreedSnapshot } from '@/domain/crypto/fearGreed';
import {
  normalizeCryptoSymbol,
  type CryptoMarketSnapshot,
  type CryptoRiskEvaluation,
} from '@/domain/crypto/types';
import type { IntegrityStatus } from '@/domain/integrity/types';
import {
  evaluateCryptoTracking,
  summarizeCryptoPortfolio,
  type CryptoPositionMetrics,
  type CryptoTrackingEntry,
} from '@/domain/math/cryptoTracking';
import { Button } from '@/ui/atoms/Button';
import { CryptoIcon } from '@/ui/atoms/CryptoIcon';
import { formatSignedRatioPct } from '@/ui/formatters/cryptoDisplay';
import { CryptoAssetRow } from '@/ui/molecules/CryptoAssetRow';
import { FearGreedThermometer } from '@/ui/molecules/FearGreedThermometer';
import { SourceAttributionFooter } from '@/ui/molecules/SourceAttributionFooter';
import { CryptoDetailSheet, type CryptoCandlesLoader } from '@/ui/organisms/CryptoDetailSheet';
import { CryptoTrackingModal } from '@/ui/organisms/CryptoTrackingModal';

export interface CryptoWatchlistItem {
  readonly symbol: string;
  readonly snapshot: CryptoMarketSnapshot | null;
  readonly evaluation: CryptoRiskEvaluation | null;
}

export type CryptoListTab = 'all' | 'tracking';

export interface CryptoWatchlistSectionProps {
  readonly items: readonly CryptoWatchlistItem[];
  readonly tracked?: Readonly<Record<string, CryptoTrackingEntry>>;
  /** Legacy alias for `tracked`. */
  readonly favorites?: readonly string[];
  readonly fearGreed?: CryptoFearGreedSnapshot | null;
  readonly isLoading?: boolean;
  readonly sourceStatus?: IntegrityStatus;
  readonly sourceCapturedAtMs?: number | null;
  readonly onQuickAddSymbol?: (symbol: string) => void;
  readonly onToggleTrack?: (symbol: string) => void;
  /** Legacy alias for `onToggleTrack`. */
  readonly onToggleFavorite?: (symbol: string) => void;
  readonly onSaveTracking?: (draft: CryptoTrackingDraft) => void;
  readonly onRemoveTracking?: (symbol: string) => void;
  readonly loadCryptoCandles?: CryptoCandlesLoader;
  readonly onOpenManageModal: () => void;
}

const POPULAR_EXTRA_CRYPTOS: readonly string[] = [
  'AVAX',
  'ARB',
  'OP',
  'NEAR',
  'ATOM',
  'PEPE',
  'TRX',
  'XLM',
  'HBAR',
  'POL',
  'APT',
  'INJ',
  'FIL',
  'RENDER',
];

const VALID_SYMBOL_REGEX = /^[A-Z0-9]{2,12}$/;
const INITIAL_PAGE_SIZE = 12;
const PAGE_INCREMENT = 12;

function formatUsdAmount(value: number): string {
  const formatted = new Intl.NumberFormat('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Math.abs(value));
  return `${value < 0 ? '-' : ''}$${formatted}`;
}

export function CryptoWatchlistSection({
  items,
  tracked,
  favorites = [],
  fearGreed = null,
  isLoading = false,
  sourceStatus,
  sourceCapturedAtMs = null,
  onQuickAddSymbol,
  onToggleTrack,
  onToggleFavorite,
  onSaveTracking,
  onRemoveTracking,
  loadCryptoCandles,
  onOpenManageModal,
}: CryptoWatchlistSectionProps) {
  const [listTab, setListTab] = useState<CryptoListTab>('all');
  const [visibleLimit, setVisibleLimit] = useState(INITIAL_PAGE_SIZE);
  const [query, setQuery] = useState('');
  const [selectedSymbol, setSelectedSymbol] = useState<string | null>(null);
  const [editingTrackingSymbol, setEditingTrackingSymbol] = useState<string | null>(null);

  const handleToggleTrack = onToggleTrack ?? onToggleFavorite;

  const normalizedQuery = normalizeCryptoSymbol(query);
  const existingSet = useMemo(
    () => new Set(items.map((item) => normalizeCryptoSymbol(item.symbol))),
    [items],
  );

  // Build effective tracking map from `tracked` prop (or fallback from legacy `favorites` array)
  const trackedMap = useMemo<Readonly<Record<string, CryptoTrackingEntry>>>(() => {
    if (tracked !== undefined) {
      const normalized: Record<string, CryptoTrackingEntry> = {};
      for (const [rawSym, entry] of Object.entries(tracked)) {
        const sym = normalizeCryptoSymbol(rawSym);
        if (sym.length > 0) {
          normalized[sym] = { ...entry, symbol: sym };
        }
      }
      return normalized;
    }
    const fallback: Record<string, CryptoTrackingEntry> = {};
    for (const rawSym of favorites) {
      const sym = normalizeCryptoSymbol(rawSym);
      if (sym.length > 0) {
        fallback[sym] = { symbol: sym, updatedAtMs: 0 };
      }
    }
    return fallback;
  }, [favorites, tracked]);

  const pricesBySymbol = useMemo<Readonly<Record<string, number>>>(() => {
    const map: Record<string, number> = {};
    for (const item of items) {
      if (item.snapshot !== null && Number.isFinite(item.snapshot.markPrice)) {
        map[normalizeCryptoSymbol(item.symbol)] = item.snapshot.markPrice;
      }
    }
    return map;
  }, [items]);

  const metricsBySymbol = useMemo<Readonly<Record<string, CryptoPositionMetrics | null>>>(() => {
    const map: Record<string, CryptoPositionMetrics | null> = {};
    for (const [sym, entry] of Object.entries(trackedMap)) {
      const price = pricesBySymbol[sym];
      map[sym] = price !== undefined ? evaluateCryptoTracking(entry, price) : null;
    }
    return map;
  }, [pricesBySymbol, trackedMap]);

  const trackedItems = useMemo(
    () => items.filter((item) => trackedMap[normalizeCryptoSymbol(item.symbol)] !== undefined),
    [items, trackedMap],
  );

  const portfolioSummary = useMemo(
    () => summarizeCryptoPortfolio(Object.values(trackedMap), pricesBySymbol),
    [pricesBySymbol, trackedMap],
  );

  // Resolved on every render so the open detail keeps streaming live prices.
  const selectedItem = useMemo(
    () =>
      selectedSymbol === null
        ? null
        : (items.find((item) => normalizeCryptoSymbol(item.symbol) === selectedSymbol) ?? null),
    [items, selectedSymbol],
  );
  const editingItem = useMemo(
    () =>
      editingTrackingSymbol === null
        ? null
        : (items.find((item) => normalizeCryptoSymbol(item.symbol) === editingTrackingSymbol) ??
          null),
    [editingTrackingSymbol, items],
  );

  const handleCloseDetail = useCallback(() => {
    setSelectedSymbol(null);
  }, []);
  const handleSelect = useCallback((symbol: string) => {
    setSelectedSymbol(normalizeCryptoSymbol(symbol));
  }, []);
  const handleConfigureTracking = useCallback((symbol: string) => {
    setEditingTrackingSymbol(normalizeCryptoSymbol(symbol));
  }, []);
  const handleCloseTrackingModal = useCallback(() => {
    setEditingTrackingSymbol(null);
  }, []);

  const filteredItems = useMemo(() => {
    const baseList =
      normalizedQuery.length > 0 ? items : listTab === 'tracking' ? trackedItems : items;
    if (normalizedQuery.length === 0) {
      return baseList;
    }
    return baseList.filter((item) => normalizeCryptoSymbol(item.symbol).includes(normalizedQuery));
  }, [items, listTab, normalizedQuery, trackedItems]);

  const quickAddSuggestions = useMemo(() => {
    return POPULAR_EXTRA_CRYPTOS.filter((sym) => {
      if (existingSet.has(sym)) return false;
      if (normalizedQuery.length > 0) return sym.includes(normalizedQuery);
      return true;
    });
  }, [existingSet, normalizedQuery]);

  const canAddTypedQuery =
    onQuickAddSymbol !== undefined &&
    VALID_SYMBOL_REGEX.test(normalizedQuery) &&
    !existingSet.has(normalizedQuery);

  const visibleItems =
    normalizedQuery.length > 0 ? filteredItems : filteredItems.slice(0, visibleLimit);
  const remainingCount = Math.max(0, filteredItems.length - visibleItems.length);

  const showPortfolioSummary =
    listTab === 'tracking' &&
    normalizedQuery.length === 0 &&
    (portfolioSummary.positionedCount > 0 ||
      portfolioSummary.totalCurrentValueUsd > 0 ||
      portfolioSummary.triggeredAlertsCount > 0);

  return (
    <section
      aria-label="Semáforo Cripto"
      className="h-fit space-y-3.5 rounded-2xl border border-slate-800 bg-slate-900/75 p-4 sm:p-5"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2.5">
          <span
            aria-hidden="true"
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-amber-500/30 bg-amber-500/12 text-amber-400"
          >
            <Coins className="h-4 w-4" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <h2 className="text-sm font-semibold text-slate-100 sm:text-base">Semáforo Cripto</h2>
            <p className="text-xs text-slate-400">
              {items.length} activas · tocá cualquiera para velas y métricas
            </p>
          </div>
        </div>
        <Button variant="secondary" size="sm" onClick={onOpenManageModal}>
          <SlidersHorizontal className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>Gestionar</span>
        </Button>
      </div>

      <FearGreedThermometer snapshot={fearGreed} isLoading={isLoading} />

      <div className="flex items-center gap-1.5">
        <Button
          variant={listTab === 'all' ? 'primary' : 'secondary'}
          size="sm"
          aria-pressed={listTab === 'all'}
          onClick={() => {
            setListTab('all');
            setVisibleLimit(INITIAL_PAGE_SIZE);
          }}
        >
          <span>Todas</span>
          <span className="font-mono text-[10px] opacity-80">({items.length})</span>
        </Button>
        <Button
          variant={listTab === 'tracking' ? 'primary' : 'secondary'}
          size="sm"
          aria-pressed={listTab === 'tracking'}
          onClick={() => {
            setListTab('tracking');
            setVisibleLimit(INITIAL_PAGE_SIZE);
          }}
        >
          <Bookmark
            className={`h-3.5 w-3.5 shrink-0 ${listTab === 'tracking' ? 'fill-current' : 'text-amber-400'}`}
            aria-hidden="true"
          />
          <span>Seguimiento</span>
          <span className="font-mono text-[10px] opacity-80">({trackedItems.length})</span>
          {portfolioSummary.triggeredAlertsCount > 0 ? (
            <span className="inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-emerald-500/25 px-1 font-mono text-[10px] font-bold text-emerald-300">
              {portfolioSummary.triggeredAlertsCount}
            </span>
          ) : null}
        </Button>
      </div>

      {showPortfolioSummary ? (
        <div className="grid grid-cols-2 gap-2.5 rounded-xl border border-slate-800/90 bg-slate-950/75 p-3 text-xs">
          {portfolioSummary.totalCurrentValueUsd > 0 ? (
            <div>
              <span className="block text-[10px] tracking-wider text-slate-500 uppercase">
                En seguimiento
              </span>
              <span className="font-mono text-sm font-bold text-slate-100 tabular-nums">
                {formatUsdAmount(portfolioSummary.totalCurrentValueUsd)}
              </span>
            </div>
          ) : null}

          {portfolioSummary.positionedCount > 0 && portfolioSummary.totalPnlPct !== null ? (
            <div>
              <span className="block text-[10px] tracking-wider text-slate-500 uppercase">
                P&amp;L total
              </span>
              <span
                className={`font-mono text-sm font-bold tabular-nums ${
                  portfolioSummary.totalPnlUsd >= 0 ? 'text-emerald-400' : 'text-rose-400'
                }`}
              >
                {portfolioSummary.totalPnlUsd >= 0 ? '+' : ''}
                {formatUsdAmount(portfolioSummary.totalPnlUsd)} (
                {formatSignedRatioPct(portfolioSummary.totalPnlPct)})
              </span>
            </div>
          ) : null}

          {portfolioSummary.triggeredAlertsCount > 0 ? (
            <div className="col-span-2 flex items-center gap-1.5 border-t border-slate-800/80 pt-2 text-[11px] font-medium text-amber-300">
              <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>
                {portfolioSummary.triggeredAlertsCount === 1
                  ? '1 alerta de precio alcanzada'
                  : `${String(portfolioSummary.triggeredAlertsCount)} alertas de precio alcanzadas`}
              </span>
            </div>
          ) : null}
        </div>
      ) : null}

      {onQuickAddSymbol !== undefined ? (
        <div className="space-y-2">
          <div className="flex items-center gap-2">
            <div className="relative flex-1">
              <Search
                className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-500"
                aria-hidden="true"
              />
              <input
                type="search"
                aria-label="Buscar o agregar cripto"
                placeholder="Buscar o sumar ticker (ej. AVAX, ARB, PEPE, NEAR)..."
                value={query}
                onChange={(event) => {
                  setQuery(event.target.value);
                  setVisibleLimit(INITIAL_PAGE_SIZE);
                }}
                className="h-10 w-full rounded-lg border border-slate-800 bg-slate-950/90 pr-3 pl-9 text-xs text-slate-100 placeholder:text-slate-500 focus:border-sky-500 focus:outline-none"
              />
            </div>
            {canAddTypedQuery ? (
              <Button
                variant="success"
                size="md"
                onClick={() => {
                  onQuickAddSymbol(normalizedQuery);
                  setQuery('');
                }}
              >
                <Plus className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Sumar {normalizedQuery}</span>
              </Button>
            ) : null}
          </div>

          {quickAddSuggestions.length > 0 ? (
            <div className="relative">
              <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto py-1 pr-6 touch-pan-x">
                <span className="shrink-0 text-[10px] font-medium tracking-wider text-slate-500 uppercase">
                  Sumar rápido:
                </span>
                {quickAddSuggestions.slice(0, 10).map((sym) => (
                  <button
                    key={sym}
                    type="button"
                    onClick={() => {
                      onQuickAddSymbol(sym);
                      setQuery('');
                    }}
                    className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full border border-slate-800 bg-slate-950/85 pr-2.5 pl-1.5 text-[11px] font-medium text-slate-300 transition-colors hover:border-emerald-500/50 hover:text-emerald-300"
                  >
                    <CryptoIcon symbol={sym} size="sm" />
                    <span className="font-mono">{sym}</span>
                    <Plus className="h-3 w-3 text-slate-500" aria-hidden="true" />
                  </button>
                ))}
              </div>
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-y-0 right-0 w-8 bg-gradient-to-l from-slate-900 to-transparent"
              />
            </div>
          ) : null}
        </div>
      ) : null}

      {visibleItems.length > 0 ? (
        <div className="divide-y divide-slate-800/80 overflow-hidden rounded-xl border border-slate-800/90 bg-slate-950/70">
          {visibleItems.map((item) => {
            const normalized = normalizeCryptoSymbol(item.symbol);
            const entry = trackedMap[normalized] ?? null;
            const metrics = metricsBySymbol[normalized] ?? null;
            return (
              <CryptoAssetRow
                key={item.symbol}
                symbol={item.symbol}
                snapshot={item.snapshot}
                evaluation={item.evaluation}
                isTracked={entry !== null}
                trackingEntry={entry}
                trackingMetrics={metrics}
                showTrackingDetails={listTab === 'tracking' && normalizedQuery.length === 0}
                onSelect={handleSelect}
                {...(handleToggleTrack !== undefined ? { onToggleTrack: handleToggleTrack } : {})}
                {...(onSaveTracking !== undefined
                  ? { onConfigureTracking: handleConfigureTracking }
                  : {})}
              />
            );
          })}
        </div>
      ) : listTab === 'tracking' && normalizedQuery.length === 0 ? (
        <p className="rounded-xl border border-slate-800 bg-slate-950/60 p-3 text-xs text-slate-400">
          Todavía no pusiste ninguna moneda en seguimiento. Tocá el marcador en cualquier cripto
          para seguir su posición y alertas de precio acá.
        </p>
      ) : (
        <p className="rounded-xl border border-slate-800 bg-slate-950/60 p-3 text-xs text-slate-400">
          No tenés &quot;{normalizedQuery}&quot; en tu lista todavía. Tocá &quot;Sumar{' '}
          {normalizedQuery}&quot; arriba para analizarla en vivo.
        </p>
      )}

      {remainingCount > 0 ? (
        <Button
          variant="ghost"
          size="sm"
          fullWidth
          onClick={() => {
            setVisibleLimit((prev) => prev + PAGE_INCREMENT);
          }}
        >
          <ChevronDown className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>Ver más ({remainingCount})</span>
        </Button>
      ) : null}

      <SourceAttributionFooter
        sources={[
          { name: 'Binance (Spot + Futuros)', url: 'https://www.binance.com' },
          {
            name: 'Alternative.me (Miedo y Codicia)',
            url: 'https://alternative.me/crypto/fear-and-greed-index/',
          },
        ]}
        status={
          sourceStatus ?? (items.some((i) => i.snapshot !== null) ? 'FRESH' : 'OFFLINE_EMPTY')
        }
        capturedAtMs={sourceCapturedAtMs}
        isSyncing={isLoading}
      />

      <CryptoDetailSheet
        item={selectedItem}
        isTracked={
          selectedItem !== null &&
          trackedMap[normalizeCryptoSymbol(selectedItem.symbol)] !== undefined
        }
        trackingEntry={
          selectedItem !== null
            ? (trackedMap[normalizeCryptoSymbol(selectedItem.symbol)] ?? null)
            : null
        }
        onClose={handleCloseDetail}
        {...(loadCryptoCandles !== undefined ? { loadCandles: loadCryptoCandles } : {})}
        {...(handleToggleTrack !== undefined ? { onToggleTrack: handleToggleTrack } : {})}
        {...(onSaveTracking !== undefined
          ? {
              onConfigureTracking: (sym) => {
                setSelectedSymbol(null);
                handleConfigureTracking(sym);
              },
            }
          : {})}
      />

      {onSaveTracking !== undefined ? (
        <CryptoTrackingModal
          symbol={editingTrackingSymbol}
          currentPrice={editingItem?.snapshot?.markPrice ?? null}
          existingEntry={
            editingTrackingSymbol !== null ? (trackedMap[editingTrackingSymbol] ?? null) : null
          }
          onSave={onSaveTracking}
          {...(onRemoveTracking !== undefined ? { onRemove: onRemoveTracking } : {})}
          onClose={handleCloseTrackingModal}
        />
      ) : null}
    </section>
  );
}
