import { ChevronDown, Coins, Plus, Search, SlidersHorizontal, Star } from 'lucide-react';
import { useCallback, useMemo, useState } from 'react';
import {
  normalizeCryptoSymbol,
  type CryptoMarketSnapshot,
  type CryptoRiskEvaluation,
} from '@/domain/crypto/types';
import type { IntegrityStatus } from '@/domain/integrity/types';
import { Button } from '@/ui/atoms/Button';
import { CryptoIcon } from '@/ui/atoms/CryptoIcon';
import { CryptoAssetRow } from '@/ui/molecules/CryptoAssetRow';
import { SourceAttributionFooter } from '@/ui/molecules/SourceAttributionFooter';
import { CryptoDetailSheet, type CryptoCandlesLoader } from '@/ui/organisms/CryptoDetailSheet';

export interface CryptoWatchlistItem {
  readonly symbol: string;
  readonly snapshot: CryptoMarketSnapshot | null;
  readonly evaluation: CryptoRiskEvaluation | null;
}

export type CryptoListTab = 'all' | 'favorites';

export interface CryptoWatchlistSectionProps {
  readonly items: readonly CryptoWatchlistItem[];
  readonly favorites?: readonly string[];
  readonly isLoading?: boolean;
  readonly sourceStatus?: IntegrityStatus;
  readonly sourceCapturedAtMs?: number | null;
  readonly onQuickAddSymbol?: (symbol: string) => void;
  readonly onToggleFavorite?: (symbol: string) => void;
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

export function CryptoWatchlistSection({
  items,
  favorites = [],
  isLoading = false,
  sourceStatus,
  sourceCapturedAtMs = null,
  onQuickAddSymbol,
  onToggleFavorite,
  loadCryptoCandles,
  onOpenManageModal,
}: CryptoWatchlistSectionProps) {
  const [listTab, setListTab] = useState<CryptoListTab>('all');
  const [visibleLimit, setVisibleLimit] = useState(INITIAL_PAGE_SIZE);
  const [query, setQuery] = useState('');
  const [selectedSymbol, setSelectedSymbol] = useState<string | null>(null);

  const normalizedQuery = normalizeCryptoSymbol(query);
  const existingSet = useMemo(
    () => new Set(items.map((item) => normalizeCryptoSymbol(item.symbol))),
    [items],
  );
  const favoriteSet = useMemo(() => new Set(favorites.map(normalizeCryptoSymbol)), [favorites]);

  const favoriteItems = useMemo(
    () => items.filter((item) => favoriteSet.has(normalizeCryptoSymbol(item.symbol))),
    [favoriteSet, items],
  );

  // Resolved on every render so the open detail keeps streaming live prices.
  const selectedItem = useMemo(
    () =>
      selectedSymbol === null
        ? null
        : (items.find((item) => normalizeCryptoSymbol(item.symbol) === selectedSymbol) ?? null),
    [items, selectedSymbol],
  );
  const handleCloseDetail = useCallback(() => {
    setSelectedSymbol(null);
  }, []);
  const handleSelect = useCallback((symbol: string) => {
    setSelectedSymbol(normalizeCryptoSymbol(symbol));
  }, []);

  const filteredItems = useMemo(() => {
    const baseList =
      normalizedQuery.length > 0 ? items : listTab === 'favorites' ? favoriteItems : items;
    if (normalizedQuery.length === 0) {
      return baseList;
    }
    return baseList.filter((item) => normalizeCryptoSymbol(item.symbol).includes(normalizedQuery));
  }, [favoriteItems, items, listTab, normalizedQuery]);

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
          variant={listTab === 'favorites' ? 'primary' : 'secondary'}
          size="sm"
          aria-pressed={listTab === 'favorites'}
          onClick={() => {
            setListTab('favorites');
            setVisibleLimit(INITIAL_PAGE_SIZE);
          }}
        >
          <Star
            className={`h-3.5 w-3.5 shrink-0 ${listTab === 'favorites' ? 'fill-current' : 'text-amber-400'}`}
            aria-hidden="true"
          />
          <span>Favoritas</span>
          <span className="font-mono text-[10px] opacity-80">({favoriteItems.length})</span>
        </Button>
      </div>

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
            return (
              <CryptoAssetRow
                key={item.symbol}
                symbol={item.symbol}
                snapshot={item.snapshot}
                evaluation={item.evaluation}
                isFavorite={favoriteSet.has(normalized)}
                onSelect={handleSelect}
                {...(onToggleFavorite !== undefined ? { onToggleFavorite } : {})}
              />
            );
          })}
        </div>
      ) : listTab === 'favorites' && normalizedQuery.length === 0 ? (
        <p className="rounded-xl border border-slate-800 bg-slate-950/60 p-3 text-xs text-slate-400">
          Todavía no marcaste favoritas. Tocá la estrella en cualquier cripto para fijarla acá.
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
        sources={[{ name: 'Binance (Spot + Futuros)', url: 'https://www.binance.com' }]}
        status={
          sourceStatus ?? (items.some((i) => i.snapshot !== null) ? 'FRESH' : 'OFFLINE_EMPTY')
        }
        capturedAtMs={sourceCapturedAtMs}
        isSyncing={isLoading}
      />

      <CryptoDetailSheet
        item={selectedItem}
        isFavorite={
          selectedItem !== null && favoriteSet.has(normalizeCryptoSymbol(selectedItem.symbol))
        }
        onClose={handleCloseDetail}
        {...(loadCryptoCandles !== undefined ? { loadCandles: loadCryptoCandles } : {})}
        {...(onToggleFavorite !== undefined ? { onToggleFavorite } : {})}
      />
    </section>
  );
}
