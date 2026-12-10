import {
  AlertTriangle,
  Bookmark,
  CheckCircle2,
  ShieldAlert,
  SlidersHorizontal,
  Target,
} from 'lucide-react';
import type { ReactNode } from 'react';
import type { CryptoMarketSnapshot, CryptoRiskEvaluation } from '@/domain/crypto/types';
import type {
  CryptoPositionMetrics,
  CryptoTrackingEntry,
  TrackingAlertStatus,
} from '@/domain/math/cryptoTracking';
import { ChangePill } from '@/ui/atoms/ChangePill';
import { CryptoIcon, getCryptoMeta } from '@/ui/atoms/CryptoIcon';
import { MiniSparkline } from '@/ui/atoms/MiniSparkline';
import {
  computeDailyChangeRatio,
  CRYPTO_SIGNAL_META,
  formatSignedRatioPct,
  formatUsdPrice,
  resolveSparklineTrend,
} from '@/ui/formatters/cryptoDisplay';

export interface CryptoAssetRowProps {
  readonly symbol: string;
  readonly snapshot: CryptoMarketSnapshot | null;
  readonly evaluation: CryptoRiskEvaluation | null;
  readonly isTracked?: boolean;
  /** Legacy alias for `isTracked`. */
  readonly isFavorite?: boolean;
  readonly trackingEntry?: CryptoTrackingEntry | null;
  readonly trackingMetrics?: CryptoPositionMetrics | null;
  readonly showTrackingDetails?: boolean;
  /** When provided, the row body becomes a button that opens the detail sheet. */
  readonly onSelect?: (symbol: string) => void;
  readonly onToggleTrack?: (symbol: string) => void;
  /** Legacy alias for `onToggleTrack`. */
  readonly onToggleFavorite?: (symbol: string) => void;
  readonly onConfigureTracking?: (symbol: string) => void;
}

function formatUsdSigned(value: number): string {
  const abs = Math.abs(value);
  const formatted = new Intl.NumberFormat('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(abs);
  return `${value >= 0 ? '+' : '-'}$${formatted}`;
}

function formatUsdPlain(value: number): string {
  const formatted = new Intl.NumberFormat('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Math.abs(value));
  return `$${formatted}`;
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

function AssetIdentity({
  symbol,
  subtitle,
  compactAlert,
}: {
  readonly symbol: string;
  readonly subtitle: ReactNode;
  readonly compactAlert?: 'TARGET_HIT' | 'STOP_HIT' | null;
}) {
  const assetMeta = getCryptoMeta(symbol);
  const hasDistinctName = assetMeta.name.toUpperCase() !== symbol.trim().toUpperCase();

  return (
    <div className="flex min-w-0 flex-1 items-center gap-3">
      <CryptoIcon symbol={symbol} size="md" />
      <div className="min-w-0">
        <div className="flex items-center gap-1.5">
          <span className="font-mono text-sm font-bold tracking-tight text-slate-100">
            {symbol}
          </span>
          {hasDistinctName ? (
            <span className="truncate text-[11px] font-medium text-slate-400">
              {assetMeta.name}
            </span>
          ) : null}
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
        <div className="mt-0.5">{subtitle}</div>
      </div>
    </div>
  );
}

/**
 * TradingView-style watchlist row with optional live position / price-alert tracking strip
 * shown inside the Seguimiento tab.
 */
export function CryptoAssetRow({
  symbol,
  snapshot,
  evaluation,
  isTracked,
  isFavorite,
  trackingEntry = null,
  trackingMetrics = null,
  showTrackingDetails = false,
  onSelect,
  onToggleTrack,
  onToggleFavorite,
  onConfigureTracking,
}: CryptoAssetRowProps) {
  const trackedActive = isTracked ?? isFavorite ?? false;
  const handleToggle = onToggleTrack ?? onToggleFavorite;

  const trackButton =
    handleToggle !== undefined ? (
      <button
        type="button"
        aria-label={trackedActive ? `Quitar ${symbol} de seguimiento` : `Seguir ${symbol}`}
        aria-pressed={trackedActive}
        onClick={() => {
          handleToggle(symbol);
        }}
        className="mr-1 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-slate-800 hover:text-amber-300"
      >
        <Bookmark
          className={`h-4 w-4 ${trackedActive ? 'fill-amber-400 text-amber-400' : 'text-slate-500'}`}
          aria-hidden="true"
        />
      </button>
    ) : null;

  const bodyClass = `flex min-w-0 flex-1 items-center gap-3 py-3 pl-3 text-left ${
    handleToggle !== undefined ? 'pr-1' : 'pr-3'
  }`;

  const hasTrackingConfig =
    trackingEntry !== null &&
    (trackingEntry.entryPrice !== undefined ||
      trackingEntry.quantity !== undefined ||
      trackingEntry.targetPrice !== undefined ||
      trackingEntry.stopLossPrice !== undefined ||
      trackingEntry.note !== undefined);

  const trackingStrip = showTrackingDetails ? (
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
                  P&amp;L {formatUsdSigned(trackingMetrics.pnlUsd)} (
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
                  Tenencia {formatUsdPlain(trackingMetrics.currentValueUsd)}
                </span>
              ) : null}
              {renderAlertBadge(trackingMetrics.alertStatus)}
            </div>

            {onConfigureTracking !== undefined ? (
              <button
                type="button"
                aria-label={`Editar seguimiento de ${symbol}`}
                onClick={() => {
                  onConfigureTracking(symbol);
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
                    ${formatUsdPrice(trackingMetrics.stopLossPrice)}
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
                    ${formatUsdPrice(trackingMetrics.targetPrice)}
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
              ? 'Esperando precio verificado para calcular P&L'
              : 'Sin posición ni objetivos cargados'}
          </span>
          {onConfigureTracking !== undefined ? (
            <button
              type="button"
              aria-label={`Configurar seguimiento de ${symbol}`}
              onClick={() => {
                onConfigureTracking(symbol);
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
  ) : null;

  if (snapshot === null || evaluation === null) {
    return (
      <article data-symbol={symbol}>
        <div className="flex items-center">
          <div className={bodyClass}>
            <AssetIdentity
              symbol={symbol}
              subtitle={<p className="text-[11px] text-slate-500">Sin datos verificados</p>}
            />
            <span className="inline-flex shrink-0 items-center gap-1 text-[11px] font-medium text-rose-400">
              <ShieldAlert className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>Bloqueado</span>
            </span>
          </div>
          {trackButton}
        </div>
        {trackingStrip}
      </article>
    );
  }

  const signalMeta = CRYPTO_SIGNAL_META[evaluation.signal];
  const SignalIcon = signalMeta.Icon;
  const dailyChangeRatio = computeDailyChangeRatio(snapshot.dailyCloses);
  const compactAlert =
    !showTrackingDetails &&
    (trackingMetrics?.alertStatus === 'TARGET_HIT' || trackingMetrics?.alertStatus === 'STOP_HIT')
      ? trackingMetrics.alertStatus
      : null;

  const content = (
    <>
      <AssetIdentity
        symbol={symbol}
        compactAlert={compactAlert}
        subtitle={
          <span
            className={`inline-flex items-center gap-1 text-[11px] font-medium ${signalMeta.textClass}`}
          >
            <SignalIcon className="h-3 w-3 shrink-0" aria-hidden="true" />
            <span>{signalMeta.label}</span>
          </span>
        }
      />

      <span className="hidden shrink-0 min-[360px]:block">
        <MiniSparkline
          values={snapshot.dailyCloses}
          trend={resolveSparklineTrend(snapshot.dailyCloses)}
          width={52}
          height={24}
        />
      </span>

      <div className="flex shrink-0 flex-col items-end gap-1">
        <span className="inline-flex items-baseline gap-0.5 font-mono tabular-nums">
          <span className="text-[11px] text-slate-500">$</span>
          <span className="text-sm font-bold tracking-tight text-slate-100">
            {formatUsdPrice(snapshot.markPrice)}
          </span>
        </span>
        <ChangePill pct={dailyChangeRatio !== null ? dailyChangeRatio * 100 : null} />
      </div>
    </>
  );

  return (
    <article data-symbol={symbol}>
      <div className="flex items-center">
        {onSelect !== undefined ? (
          <button
            type="button"
            aria-label={`Ver detalle de ${symbol}`}
            onClick={() => {
              onSelect(symbol);
            }}
            className={`${bodyClass} transition-colors hover:bg-slate-900/70 focus-visible:bg-slate-900/70 focus-visible:outline-none active:bg-slate-900`}
          >
            {content}
          </button>
        ) : (
          <div className={bodyClass}>{content}</div>
        )}
        {trackButton}
      </div>
      {trackingStrip}
    </article>
  );
}
