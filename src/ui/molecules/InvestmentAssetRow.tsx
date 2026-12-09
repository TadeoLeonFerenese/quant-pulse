import { Star } from 'lucide-react';
import type { EvaluatedInvestmentAsset } from '@/domain/investments/types';
import { ChangePill } from '@/ui/atoms/ChangePill';
import { StockIcon } from '@/ui/atoms/StockIcon';
import {
  formatArs,
  INVESTMENT_KIND_META,
  INVESTMENT_SIGNAL_META,
} from '@/ui/formatters/investmentDisplay';

export interface InvestmentAssetRowProps {
  readonly asset: EvaluatedInvestmentAsset;
  readonly isFavorite?: boolean;
  /** When provided, the row body becomes a button that opens InvestmentDetailSheet. */
  readonly onSelect?: (asset: EvaluatedInvestmentAsset) => void;
  readonly onPrefetch?: (asset: EvaluatedInvestmentAsset) => void;
  readonly onToggleFavorite?: (symbol: string) => void;
}

/**
 * TradingView-style watchlist row for CEDEARs, Acciones, Bonos and LECAPs.
 * Shows only ticker, type, price, daily change and signal; the plain-language
 * guidance, bid/ask and spread live in the detail sheet.
 */
export function InvestmentAssetRow({
  asset,
  isFavorite = false,
  onSelect,
  onPrefetch,
  onToggleFavorite,
}: InvestmentAssetRowProps) {
  const { quote, evaluation } = asset;
  const signalMeta = INVESTMENT_SIGNAL_META[evaluation.signal];
  const SignalIcon = signalMeta.Icon;
  const kindMeta = INVESTMENT_KIND_META[quote.kind];
  const hasPrice = Number.isFinite(quote.price) && quote.price > 0;

  const bodyClass = `flex min-w-0 flex-1 items-center gap-3 py-3 pl-3 text-left ${
    onToggleFavorite !== undefined ? 'pr-1' : 'pr-3'
  }`;

  const body = (
    <>
      <StockIcon symbol={quote.symbol} kind={quote.kind} size="md" />

      <div className="min-w-0 flex-1">
        <div className="flex items-baseline gap-1.5">
          <span className="truncate font-mono text-sm font-bold tracking-tight text-slate-100">
            {quote.symbol}
          </span>
          <span className="shrink-0 text-[10px] font-medium tracking-wide text-slate-500 uppercase">
            {kindMeta.label}
          </span>
        </div>
        <span
          className={`mt-0.5 inline-flex items-center gap-1 text-[11px] font-medium ${signalMeta.textClass}`}
        >
          <SignalIcon className="h-3 w-3 shrink-0" aria-hidden="true" />
          <span>{signalMeta.label}</span>
        </span>
      </div>

      <div className="flex shrink-0 flex-col items-end gap-1">
        {hasPrice ? (
          <span className="inline-flex items-baseline gap-0.5 font-mono tabular-nums">
            <span className="text-[11px] text-slate-500">$</span>
            <span className="text-sm font-bold tracking-tight text-slate-100">
              {formatArs(quote.price)}
            </span>
          </span>
        ) : (
          <span className="text-xs text-slate-500">Sin cotización</span>
        )}
        <ChangePill pct={quote.pctChange} />
      </div>
    </>
  );

  return (
    <article data-investment-symbol={quote.symbol} className="flex items-center">
      {onSelect !== undefined ? (
        <button
          type="button"
          aria-label={`Ver detalle de ${quote.symbol}`}
          onPointerEnter={() => {
            onPrefetch?.(asset);
          }}
          onTouchStart={() => {
            onPrefetch?.(asset);
          }}
          onClick={() => {
            onSelect(asset);
          }}
          className={`${bodyClass} transition-colors hover:bg-slate-900/70 focus-visible:bg-slate-900/70 focus-visible:outline-none active:bg-slate-900`}
        >
          {body}
        </button>
      ) : (
        <div className={bodyClass}>{body}</div>
      )}

      {onToggleFavorite !== undefined ? (
        <button
          type="button"
          aria-label={
            isFavorite
              ? `Quitar ${quote.symbol} de favoritas`
              : `Guardar ${quote.symbol} en favoritas`
          }
          aria-pressed={isFavorite}
          onClick={() => {
            onToggleFavorite(quote.symbol);
          }}
          className="mr-1 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-slate-800 hover:text-amber-300"
        >
          <Star
            className={`h-4 w-4 ${isFavorite ? 'fill-amber-400 text-amber-400' : 'text-slate-500'}`}
            aria-hidden="true"
          />
        </button>
      ) : null}
    </article>
  );
}
