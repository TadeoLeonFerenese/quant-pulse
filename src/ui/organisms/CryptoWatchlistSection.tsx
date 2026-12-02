import { ChevronDown, ChevronUp, Coins, SlidersHorizontal } from 'lucide-react';
import { useState } from 'react';
import type { CryptoMarketSnapshot, CryptoRiskEvaluation } from '@/domain/crypto/types';
import type { IntegrityStatus } from '@/domain/integrity/types';
import { Button } from '@/ui/atoms/Button';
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
  readonly onOpenManageModal: () => void;
}

export function CryptoWatchlistSection({
  items,
  isLoading = false,
  sourceStatus,
  sourceCapturedAtMs = null,
  onOpenManageModal,
}: CryptoWatchlistSectionProps) {
  const isDesktop = useMediaQuery(DESKTOP_MEDIA_QUERY);
  const [isExpanded, setIsExpanded] = useState(false);

  const initialLimit = isDesktop ? DESKTOP_LIST_LIMIT : MOBILE_LIST_LIMIT;
  const hasOverflow = items.length > initialLimit;
  const visibleItems = isExpanded ? items : items.slice(0, initialLimit);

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
            <p className="text-xs text-slate-400">¿Zona de compra o sobrecalentada?</p>
          </div>
        </div>
        <Button variant="secondary" size="sm" onClick={onOpenManageModal}>
          <SlidersHorizontal className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>Gestionar</span>
        </Button>
      </div>

      <div className="space-y-2.5">
        {visibleItems.map((item) => (
          <CryptoAssetRow
            key={item.symbol}
            symbol={item.symbol}
            snapshot={item.snapshot}
            evaluation={item.evaluation}
          />
        ))}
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
