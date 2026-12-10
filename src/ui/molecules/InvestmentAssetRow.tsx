import { AlertTriangle, Bookmark, CheckCircle2, SlidersHorizontal, Target } from 'lucide-react';
import type { InvestmentTrackingEntry } from '@/application/stores/useInvestmentsStore';
import type { EvaluatedInvestmentAsset } from '@/domain/investments/types';
import type { CryptoPositionMetrics, TrackingAlertStatus } from '@/domain/math/cryptoTracking';
import { ChangePill } from '@/ui/atoms/ChangePill';
import { StockIcon } from '@/ui/atoms/StockIcon';
import { formatSignedRatioPct } from '@/ui/formatters/cryptoDisplay';
import {
  formatArs,
  formatInvestmentAmount,
  formatInvestmentSignedAmount,
  formatUsdInvestment,
  INVESTMENT_KIND_META,
  INVESTMENT_SIGNAL_META,
  resolveInvestmentCurrency,
} from '@/ui/formatters/investmentDisplay';

export interface InvestmentAssetRowProps {
  readonly asset: EvaluatedInvestmentAsset;
  readonly isTracked?: boolean;
  /** Legacy alias for `isTracked`. */
  readonly isFavorite?: boolean;
  readonly trackingEntry?: InvestmentTrackingEntry | null;
  readonly trackingMetrics?: CryptoPositionMetrics | null;
  readonly showTrackingDetails?: boolean;
  /** When provided, the row body becomes a button that opens InvestmentDetailSheet. */
  readonly onSelect?: (asset: EvaluatedInvestmentAsset) => void;
  readonly onPrefetch?: (asset: EvaluatedInvestmentAsset) => void;
  readonly onToggleTrack?: (symbol: string) => void;
  /** Legacy alias for `onToggleTrack`. */
  readonly onToggleFavorite?: (symbol: string) => void;
  readonly onConfigureTracking?: (asset: EvaluatedInvestmentAsset) => void;
}

function renderAlertBadge(status: TrackingAlertStatus) {
  if (status === 'TARGET_HIT') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/40 bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-300">
        <CheckCircle2 className="h-3 w-3 shrink-0" aria-hidden="true" />
        <span>Objetivo alcanzado</span>
      </span>
    );
  }
  if (status === 'STOP_HIT') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-rose-500/45 bg-rose-500/15 px-2 py-0.5 text-[10px] font-semibold text-rose-300">
        <AlertTriangle className="h-3 w-3 shrink-0" aria-hidden="true" />
        <span>Stop alcanzado</span>
      </span>
    );
  }
  if (status === 'APPROACHING_TARGET') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-sky-500/40 bg-sky-500/15 px-2 py-0.5 text-[10px] font-medium text-sky-300">
        <Target className="h-3 w-3 shrink-0" aria-hidden="true" />
        <span>Cerca del objetivo</span>
      </span>
    );
  }
  if (status === 'APPROACHING_STOP') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/40 bg-amber-500/15 px-2 py-0.5 text-[10px] font-medium text-amber-300">
        <AlertTriangle className="h-3 w-3 shrink-0" aria-hidden="true" />
        <span>Cerca del stop</span>
      </span>
    );
  }
  return null;
}

/**
 * TradingView-style watchlist row for CEDEARs, Acciones, Bonos and LECAPs,
 * with an optional live position & price-alert tracking strip shown in the Seguimiento tab.
 */
export function InvestmentAssetRow({
  asset,
  isTracked,
  isFavorite,
  trackingEntry = null,
  trackingMetrics = null,
  showTrackingDetails = false,
  onSelect,
  onPrefetch,
  onToggleTrack,
  onToggleFavorite,
  onConfigureTracking,
}: InvestmentAssetRowProps) {
  const { quote, evaluation } = asset;
  const trackedActive = isTracked ?? isFavorite ?? false;
  const handleToggle = onToggleTrack ?? onToggleFavorite;
  const currency = resolveInvestmentCurrency(quote.symbol, quote.kind);

  const signalMeta = INVESTMENT_SIGNAL_META[evaluation.signal];
  const SignalIcon = signalMeta.Icon;
  const kindMeta = INVESTMENT_KIND_META[quote.kind];
  const hasPrice = Number.isFinite(quote.price) && quote.price > 0;

  const bodyClass = `flex min-w-0 flex-1 items-center gap-3 py-3 pl-3 text-left ${
    handleToggle !== undefined ? 'pr-1' : 'pr-3'
  }`;

  const compactAlert =
    !showTrackingDetails &&
    (trackingMetrics?.alertStatus === 'TARGET_HIT' || trackingMetrics?.alertStatus === 'STOP_HIT')
      ? trackingMetrics.alertStatus
      : null;

  const hasTrackingConfig =
    trackingEntry !== null &&
    (trackingEntry.entryPrice !== undefined ||
      trackingEntry.quantity !== undefined ||
      trackingEntry.targetPrice !== undefined ||
      trackingEntry.stopLossPrice !== undefined ||
      trackingEntry.note !== undefined);

  const body = (
    <>
      <StockIcon symbol={quote.symbol} kind={quote.kind} size="md" />

      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5">
          <span className="truncate font-mono text-sm font-bold tracking-tight text-slate-100">
            {quote.symbol}
          </span>
          <span className="shrink-0 text-[10px] font-medium tracking-wide text-slate-500 uppercase">
            {kindMeta.label}
          </span>
          {compactAlert === 'TARGET_HIT' ? (
            <span className="shrink-0 rounded-full bg-emerald-500/20 px-1.5 py-0.5 text-[9px] font-semibold text-emerald-300">
              Obj.
            </span>
          ) : compactAlert === 'STOP_HIT' ? (
            <span className="shrink-0 rounded-full bg-rose-500/20 px-1.5 py-0.5 text-[9px] font-semibold text-rose-300">
              Stop
            </span>
          ) : null}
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
            <span className="text-[11px] text-slate-500">{currency === 'USD' ? 'US$' : '$'}</span>
            <span className="text-sm font-bold tracking-tight text-slate-100">
              {currency === 'USD' ? formatUsdInvestment(quote.price) : formatArs(quote.price)}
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
    <article data-investment-symbol={quote.symbol}>
      <div className="flex items-center">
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

        {handleToggle !== undefined ? (
          <button
            type="button"
            aria-label={
              trackedActive ? `Quitar ${quote.symbol} de seguimiento` : `Seguir ${quote.symbol}`
            }
            aria-pressed={trackedActive}
            onClick={() => {
              handleToggle(quote.symbol);
            }}
            className="mr-1 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-slate-800 hover:text-amber-300"
          >
            <Bookmark
              className={`h-4 w-4 ${trackedActive ? 'fill-amber-400 text-amber-400' : 'text-slate-500'}`}
              aria-hidden="true"
            />
          </button>
        ) : null}
      </div>

      {showTrackingDetails ? (
        <div className="space-y-2 border-t border-slate-800/70 bg-slate-900/45 px-3 py-2 text-[11px]">
          {hasTrackingConfig && trackingMetrics !== null ? (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  {trackingMetrics.pnlUsd !== null && trackingMetrics.pnlPct !== null ? (
                    <span
                      className={`font-mono font-semibold tabular-nums ${
                        trackingMetrics.pnlUsd >= 0 ? 'text-emerald-400' : 'text-rose-400'
                      }`}
                    >
                      P&amp;L {formatInvestmentSignedAmount(trackingMetrics.pnlUsd, currency)} (
                      {formatSignedRatioPct(trackingMetrics.pnlPct)})
                    </span>
                  ) : trackingMetrics.pnlPct !== null ? (
                    <span
                      className={`font-mono font-semibold tabular-nums ${
                        trackingMetrics.pnlPct >= 0 ? 'text-emerald-400' : 'text-rose-400'
                      }`}
                    >
                      {formatSignedRatioPct(trackingMetrics.pnlPct)} vs. entrada
                    </span>
                  ) : trackingMetrics.currentValueUsd !== null ? (
                    <span className="font-mono font-medium text-slate-200 tabular-nums">
                      Tenencia {formatInvestmentAmount(trackingMetrics.currentValueUsd, currency)}
                    </span>
                  ) : null}
                  {renderAlertBadge(trackingMetrics.alertStatus)}
                </div>

                {onConfigureTracking !== undefined ? (
                  <button
                    type="button"
                    aria-label={`Editar seguimiento de ${quote.symbol}`}
                    onClick={() => {
                      onConfigureTracking(asset);
                    }}
                    className="inline-flex h-7 items-center gap-1 rounded-md border border-slate-800 bg-slate-950/80 px-2 text-[10px] font-medium text-slate-300 transition-colors hover:border-sky-500/50 hover:text-sky-300"
                  >
                    <SlidersHorizontal className="h-3 w-3 shrink-0" aria-hidden="true" />
                    <span>Editar</span>
                  </button>
                ) : null}
              </div>

              {trackingMetrics.targetPrice !== null || trackingMetrics.stopLossPrice !== null ? (
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[10px] text-slate-400 tabular-nums">
                  {trackingMetrics.stopLossPrice !== null ? (
                    <span>
                      Stop{' '}
                      <span className="text-rose-300">
                        {formatInvestmentAmount(trackingMetrics.stopLossPrice, currency)}
                      </span>
                      {trackingMetrics.distanceToStopPct !== null &&
                      trackingMetrics.distanceToStopPct > 0
                        ? ` (-${(trackingMetrics.distanceToStopPct * 100).toFixed(1)}%)`
                        : ''}
                    </span>
                  ) : null}
                  {trackingMetrics.targetPrice !== null ? (
                    <span>
                      Obj.{' '}
                      <span className="text-emerald-300">
                        {formatInvestmentAmount(trackingMetrics.targetPrice, currency)}
                      </span>
                      {trackingMetrics.distanceToTargetPct !== null &&
                      trackingMetrics.distanceToTargetPct > 0
                        ? ` (+${(trackingMetrics.distanceToTargetPct * 100).toFixed(1)}%)`
                        : ''}
                    </span>
                  ) : null}
                </div>
              ) : null}

              {trackingMetrics.rangeProgressPct !== null ? (
                <div className="relative h-1.5 w-full rounded-full bg-slate-800">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-rose-500/70 via-sky-400/70 to-emerald-400/80"
                    style={{ width: `${(trackingMetrics.rangeProgressPct * 100).toFixed(1)}%` }}
                  />
                </div>
              ) : null}

              {trackingEntry.note !== undefined ? (
                <p className="truncate text-[10px] text-slate-400">{trackingEntry.note}</p>
              ) : null}
            </>
          ) : (
            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-400">
                {hasTrackingConfig
                  ? 'Esperando cotización verificada para calcular P&L'
                  : 'Sin posición ni objetivos cargados'}
              </span>
              {onConfigureTracking !== undefined ? (
                <button
                  type="button"
                  aria-label={`Configurar seguimiento de ${quote.symbol}`}
                  onClick={() => {
                    onConfigureTracking(asset);
                  }}
                  className="inline-flex h-7 shrink-0 items-center gap-1 rounded-md border border-slate-800 bg-slate-950/80 px-2 text-[10px] font-medium text-sky-300 transition-colors hover:border-sky-500/50 hover:bg-slate-900"
                >
                  <Target className="h-3 w-3 shrink-0" aria-hidden="true" />
                  <span>Configurar</span>
                </button>
              ) : null}
            </div>
          )}
        </div>
      ) : null}
    </article>
  );
}
