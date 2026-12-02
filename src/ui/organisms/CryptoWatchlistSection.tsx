import { ChevronDown, ChevronUp, Coins, Plus, Search, SlidersHorizontal } from 'lucide-react';
import { useMemo, useState } from 'react';
import {
  normalizeCryptoSymbol,
  type CryptoMarketSnapshot,
  type CryptoRiskEvaluation,
} from '@/domain/crypto/types';
import type { IntegrityStatus } from '@/domain/integrity/types';
import { Button } from '@/ui/atoms/Button';
import { CryptoIcon } from '@/ui/atoms/CryptoIcon';
import {
  DESKTOP_LIST_LIMIT,
  DESKTOP_MEDIA_QUERY,
  MOBILE_LIST_LIMIT,
  useMediaQuery,
} from '@/ui/hooks/useMediaQuery';
import { CryptoAssetRow } from '@/ui/molecules/CryptoAssetRow';
import { SourceAttributionFooter } from '@/ui/molecules/SourceAttributionFooter';

export interface CryptoWatchlistItem {
  readonly symbol: string;
  readonly snapshot: CryptoMarketSnapshot | null;
  readonly evaluation: CryptoRiskEvaluation | null;
}

export interface CryptoWatchlistSectionProps {
  readonly items: readonly CryptoWatchlistItem[];
  readonly isLoading?: boolean;
  readonly sourceStatus?: IntegrityStatus;
  readonly sourceCapturedAtMs?: number | null;
  readonly onQuickAddSymbol?: (symbol: string) => void;
  readonly onOpenManageModal: () => void;
}

const POPULAR_EXTRA_CRYPTOS: readonly string[] = [
  'AVAX',
  'DOGE',
  'SUI',
  'DOT',
  'TON',
  'ARB',
  'OP',
  'LTC',
  'UNI',
  'AAVE',
  'NEAR',
  'ATOM',
  'PEPE',
  'TRX',
  'XLM',
  'HBAR',
];

const VALID_SYMBOL_REGEX = /^[A-Z0-9]{2,12}$/;

export function CryptoWatchlistSection({
  items,
  isLoading = false,
  sourceStatus,
  sourceCapturedAtMs = null,
  onQuickAddSymbol,
  onOpenManageModal,
}: CryptoWatchlistSectionProps) {
  const isDesktop = useMediaQuery(DESKTOP_MEDIA_QUERY);
  const [isExpanded, setIsExpanded] = useState(false);
  const [query, setQuery] = useState('');

  const normalizedQuery = normalizeCryptoSymbol(query);
  const existingSet = useMemo(
    () => new Set(items.map((item) => normalizeCryptoSymbol(item.symbol))),
    [items],
  );

  const filteredItems = useMemo(() => {
    if (normalizedQuery.length === 0) {
      return items;
    }
    return items.filter((item) => normalizeCryptoSymbol(item.symbol).includes(normalizedQuery));
  }, [items, normalizedQuery]);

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

  const initialLimit = isDesktop ? DESKTOP_LIST_LIMIT : MOBILE_LIST_LIMIT;
  const hasOverflow = normalizedQuery.length === 0 && filteredItems.length > initialLimit;
  const visibleItems =
    normalizedQuery.length > 0 || isExpanded ? filteredItems : filteredItems.slice(0, initialLimit);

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
              {items.length} activas · buscá o sumá cualquier par USDT de Binance
            </p>
          </div>
        </div>
        <Button variant="secondary" size="sm" onClick={onOpenManageModal}>
          <SlidersHorizontal className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>Gestionar</span>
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
                placeholder="Buscar o sumar ticker (ej. AVAX, DOGE, SUI, PEPE)..."
                value={query}
                onChange={(event) => {
                  setQuery(event.target.value);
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
            <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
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
                  className="inline-flex h-7 shrink-0 items-center gap-1.5 rounded-full border border-slate-800 bg-slate-950/85 pr-2.5 pl-1.5 text-[11px] font-medium text-slate-300 transition-colors hover:border-emerald-500/50 hover:text-emerald-300"
                >
                  <CryptoIcon symbol={sym} size="sm" />
                  <span className="font-mono">{sym}</span>
                  <Plus className="h-3 w-3 text-slate-500" aria-hidden="true" />
                </button>
              ))}
            </div>
          ) : null}
        </div>
      ) : null}

      <div className="space-y-2.5">
        {visibleItems.map((item) => (
          <CryptoAssetRow
            key={item.symbol}
            symbol={item.symbol}
            snapshot={item.snapshot}
            evaluation={item.evaluation}
          />
        ))}
        {visibleItems.length === 0 ? (
          <p className="rounded-xl border border-slate-800 bg-slate-950/60 p-3 text-xs text-slate-400">
            No tenés &quot;{normalizedQuery}&quot; en tu lista todavía. Tocá &quot;Sumar{' '}
            {normalizedQuery}&quot; arriba para analizarla en vivo.
          </p>
        ) : null}
      </div>

      {hasOverflow ? (
        <Button
          variant="ghost"
          size="sm"
          fullWidth
          aria-expanded={isExpanded}
          onClick={() => {
            setIsExpanded((prev) => !prev);
          }}
        >
          {isExpanded ? (
            <>
              <ChevronUp className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Ver menos</span>
            </>
          ) : (
            <>
              <ChevronDown className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Ver más</span>
            </>
          )}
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
    </section>
  );
}
