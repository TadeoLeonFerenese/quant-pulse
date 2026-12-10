import { Bookmark, Info, Target } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { BinanceKlineInterval, OhlcCandle } from '@/domain/charts/types';
import type { CryptoMarketSnapshot, CryptoRiskEvaluation } from '@/domain/crypto/types';
import type { FetchResult } from '@/domain/integrity/ports';
import { evaluateCryptoTracking, type CryptoTrackingEntry } from '@/domain/math/cryptoTracking';
import { Button } from '@/ui/atoms/Button';
import { ChangePill } from '@/ui/atoms/ChangePill';
import { CryptoIcon, getCryptoMeta } from '@/ui/atoms/CryptoIcon';
import { StatusPill } from '@/ui/atoms/StatusPill';
import {
  computeDailyChangeRatio,
  CRYPTO_SIGNAL_META,
  formatClockTime,
  formatCompactNumber,
  formatRatioPct,
  formatSignedRatioPct,
  formatUsdPrice,
  FUNDING_LABELS,
  REGIME_LABELS,
  TREND_LABELS,
} from '@/ui/formatters/cryptoDisplay';
import { CandlestickChart, type CryptoChartMode } from '@/ui/molecules/CandlestickChart';
import {
  DetailStatList,
  type DetailStat,
  type DetailStatTone,
} from '@/ui/molecules/DetailStatList';
import { ModalDialog } from '@/ui/molecules/ModalDialog';

export interface CryptoDetailItem {
  readonly symbol: string;
  readonly snapshot: CryptoMarketSnapshot | null;
  readonly evaluation: CryptoRiskEvaluation | null;
}

export type CryptoCandlesLoader = (
  symbol: string,
  interval: BinanceKlineInterval,
) => Promise<FetchResult<readonly OhlcCandle[]>>;

export interface CryptoDetailSheetProps {
  /** Selected asset; `null` (or missing data) keeps the sheet closed. */
  readonly item: CryptoDetailItem | null;
  readonly isTracked?: boolean;
  /** Legacy alias for `isTracked`. */
  readonly isFavorite?: boolean;
  readonly trackingEntry?: CryptoTrackingEntry | null;
  readonly loadCandles?: CryptoCandlesLoader;
  readonly onToggleTrack?: (symbol: string) => void;
  /** Legacy alias for `onToggleTrack`. */
  readonly onToggleFavorite?: (symbol: string) => void;
  readonly onConfigureTracking?: (symbol: string) => void;
  readonly onClose: () => void;
}

type CandleCacheEntry =
  | { readonly status: 'loaded'; readonly candles: readonly OhlcCandle[] }
  | { readonly status: 'error' };

const MIN_REWARD_TO_RISK = 2.5;

function formatUsdAmount(value: number): string {
  const formatted = new Intl.NumberFormat('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Math.abs(value));
  return `${value < 0 ? '-' : ''}$${formatted}`;
}

function buildTrackingStats(entry: CryptoTrackingEntry, markPrice: number): readonly DetailStat[] {
  const metrics = evaluateCryptoTracking(entry, markPrice);
  if (metrics === null) {
    return [];
  }

  const stats: DetailStat[] = [];
  if (metrics.entryPrice !== null) {
    stats.push({ label: 'Precio de entrada', value: `$${formatUsdPrice(metrics.entryPrice)}` });
  }
  if (metrics.quantity !== null) {
    stats.push({ label: 'Cantidad', value: `${String(metrics.quantity)} ${entry.symbol}` });
  }
  if (metrics.currentValueUsd !== null) {
    stats.push({ label: 'Valor actual', value: formatUsdAmount(metrics.currentValueUsd) });
  }
  if (metrics.pnlUsd !== null && metrics.pnlPct !== null) {
    stats.push({
      label: 'P&L en vivo',
      value: `${metrics.pnlUsd >= 0 ? '+' : ''}${formatUsdAmount(metrics.pnlUsd)} (${formatSignedRatioPct(metrics.pnlPct)})`,
      tone: metrics.pnlUsd >= 0 ? 'positive' : 'negative',
    });
  } else if (metrics.pnlPct !== null) {
    stats.push({
      label: 'Variación vs. entrada',
      value: formatSignedRatioPct(metrics.pnlPct),
      tone: metrics.pnlPct >= 0 ? 'positive' : 'negative',
    });
  }
  if (metrics.targetPrice !== null) {
    const dist =
      metrics.distanceToTargetPct !== null
        ? metrics.distanceToTargetPct <= 0
          ? 'Objetivo alcanzado'
          : `Falta ${formatSignedRatioPct(metrics.distanceToTargetPct)}`
        : undefined;
    stats.push({
      label: 'Precio objetivo',
      value: `$${formatUsdPrice(metrics.targetPrice)}`,
      tone: metrics.alertStatus === 'TARGET_HIT' ? 'positive' : 'default',
      ...(dist !== undefined ? { hint: dist } : {}),
    });
  }
  if (metrics.stopLossPrice !== null) {
    const dist =
      metrics.distanceToStopPct !== null
        ? metrics.distanceToStopPct <= 0
          ? 'Stop-loss alcanzado'
          : `Margen -${(metrics.distanceToStopPct * 100).toFixed(2)}%`
        : undefined;
    stats.push({
      label: 'Stop-loss',
      value: `$${formatUsdPrice(metrics.stopLossPrice)}`,
      tone: metrics.alertStatus === 'STOP_HIT' ? 'negative' : 'default',
      ...(dist !== undefined ? { hint: dist } : {}),
    });
  }
  return stats;
}

function buildRegimeStats(evaluation: CryptoRiskEvaluation): {
  readonly stats: readonly DetailStat[];
  readonly emptyMessage?: string;
} {
  const { regime } = evaluation;
  if (regime.status === 'INSUFFICIENT_HISTORY') {
    return {
      stats: [],
      emptyMessage: `Historial insuficiente (${String(regime.availableSamples)}/${String(regime.requiredSamples)} muestras) para clasificar el régimen.`,
    };
  }
  if (regime.status !== 'READY') {
    return { stats: [], emptyMessage: 'Datos de precio inválidos para clasificar el régimen.' };
  }

  const trendTone: DetailStatTone =
    regime.trendDirection === 'UP'
      ? 'positive'
      : regime.trendDirection === 'DOWN'
        ? 'negative'
        : 'muted';

  return {
    stats: [
      {
        label: 'Régimen',
        value: REGIME_LABELS[regime.regime],
        tone: regime.regime === 'PANIC_LIQUIDATION' ? 'negative' : 'default',
      },
      { label: 'Tendencia', value: TREND_LABELS[regime.trendDirection], tone: trendTone },
      {
        label: 'Volatilidad diaria',
        hint: 'Desvío típico de un día',
        value: formatRatioPct(regime.volatility),
      },
      {
        label: 'Eficiencia de tendencia',
        hint: '0 = ruido · 1 = movimiento limpio',
        value: regime.efficiencyRatio.toFixed(2),
      },
      {
        label: 'Retorno del período',
        value: formatSignedRatioPct(regime.cumulativeReturnPct),
        tone: regime.cumulativeReturnPct >= 0 ? 'positive' : 'negative',
      },
    ],
  };
}

function buildFundingStats(
  snapshot: CryptoMarketSnapshot,
  evaluation: CryptoRiskEvaluation,
): { readonly stats: readonly DetailStat[]; readonly emptyMessage?: string } {
  const { fundingCascade } = evaluation;
  if (fundingCascade === null) {
    return {
      stats: [],
      emptyMessage:
        'Este par no tiene futuros perpetuos en Binance: sin funding ni interés abierto.',
    };
  }

  const levelTone: DetailStatTone =
    fundingCascade.level === 'CASCADE_LONG_SQUEEZE' ||
    fundingCascade.level === 'CASCADE_SHORT_SQUEEZE'
      ? 'negative'
      : fundingCascade.level === 'ELEVATED'
        ? 'warning'
        : 'positive';

  return {
    stats: [
      { label: 'Estado', value: FUNDING_LABELS[fundingCascade.level], tone: levelTone },
      {
        label: 'Funding rate',
        hint: 'Costo de mantener posiciones long cada 8 h',
        value: `${(snapshot.fundingRate * 100).toFixed(4)}%`,
      },
      { label: 'Interés abierto', value: formatCompactNumber(snapshot.openInterest) },
      {
        label: 'Cambio de interés abierto',
        value: formatSignedRatioPct(snapshot.openInterestChangePct),
        tone: snapshot.openInterestChangePct >= 0 ? 'positive' : 'negative',
      },
    ],
  };
}

function buildVarStats(evaluation: CryptoRiskEvaluation): {
  readonly stats: readonly DetailStat[];
  readonly emptyMessage?: string;
} {
  const { varAsymmetry } = evaluation;
  if (varAsymmetry.status === 'INSUFFICIENT_HISTORY') {
    return {
      stats: [],
      emptyMessage: `Historial insuficiente (${String(varAsymmetry.availableSamples)}/${String(varAsymmetry.requiredSamples)} retornos) para estimar el VaR.`,
    };
  }
  if (varAsymmetry.status !== 'READY') {
    return { stats: [], emptyMessage: 'Datos inválidos para estimar el VaR.' };
  }

  const var99 = Math.max(varAsymmetry.parametricVaR99, varAsymmetry.historicalVaR99);
  const rr = varAsymmetry.rewardToRiskRatio;

  return {
    stats: [
      {
        label: 'Caída probable · VaR 95%',
        hint: 'Peor día esperable 19 de cada 20',
        value: formatRatioPct(varAsymmetry.conservativeDownsideRiskPct),
        tone: 'negative',
      },
      {
        label: 'Caída extrema · VaR 99%',
        hint: 'Peor día esperable 99 de cada 100',
        value: formatRatioPct(var99),
        tone: 'negative',
      },
      {
        label: 'Potencial alcista',
        value: formatRatioPct(varAsymmetry.upsideRewardPct),
        tone: 'positive',
      },
      {
        label: 'Beneficio / Riesgo',
        hint: `Mínimo viable ${MIN_REWARD_TO_RISK.toFixed(1)}:1`,
        value: rr !== null ? `${rr.toFixed(2)}:1` : '--',
        tone: varAsymmetry.isAsymmetricallyViable ? 'positive' : 'muted',
      },
    ],
  };
}

/**
 * Detail view opened when tapping a crypto row (TradingView "symbol details" pattern):
 * renders Japanese candlesticks (OHLCV) + tracking position/targets + full regime, funding/OI, and VaR metrics.
 */
export function CryptoDetailSheet({
  item,
  isTracked,
  isFavorite,
  trackingEntry = null,
  loadCandles,
  onToggleTrack,
  onToggleFavorite,
  onConfigureTracking,
  onClose,
}: CryptoDetailSheetProps) {
  const [interval, setInterval] = useState<BinanceKlineInterval>('1d');
  const [chartMode, setChartMode] = useState<CryptoChartMode>('candlestick');
  const [candleCache, setCandleCache] = useState<Readonly<Record<string, CandleCacheEntry>>>({});

  const trackedActive = isTracked ?? isFavorite ?? trackingEntry !== null;
  const handleToggle = onToggleTrack ?? onToggleFavorite;

  const snapshot = item?.snapshot ?? null;
  const evaluation = item?.evaluation ?? null;
  const symbol = item?.symbol ?? null;
  const cacheKey = symbol !== null ? `${symbol}:${interval}` : null;
  const cachedEntry = cacheKey !== null ? candleCache[cacheKey] : undefined;

  const hasSnapshotDailyCandles = interval === '1d' && (snapshot?.dailyCandles?.length ?? 0) >= 2;
  const needsRemoteFetch =
    symbol !== null &&
    snapshot !== null &&
    evaluation !== null &&
    !hasSnapshotDailyCandles &&
    loadCandles !== undefined &&
    cachedEntry === undefined;

  useEffect(() => {
    if (!needsRemoteFetch || cacheKey === null) {
      return;
    }

    let cancelled = false;
    void loadCandles(symbol, interval).then((result) => {
      if (cancelled) return;
      setCandleCache((prev) => ({
        ...prev,
        [cacheKey]: result.ok ? { status: 'loaded', candles: result.data } : { status: 'error' },
      }));
    });

    return () => {
      cancelled = true;
    };
  }, [cacheKey, interval, loadCandles, needsRemoteFetch, symbol]);

  if (item === null || snapshot === null || evaluation === null) {
    return null;
  }

  const meta = getCryptoMeta(item.symbol);
  const hasDistinctName = meta.name.toUpperCase() !== item.symbol.trim().toUpperCase();
  const title = hasDistinctName ? `${item.symbol} · ${meta.name}` : item.symbol;

  const signalMeta = CRYPTO_SIGNAL_META[evaluation.signal];
  const dailyChangeRatio = computeDailyChangeRatio(snapshot.dailyCloses);
  const regimeBlock = buildRegimeStats(evaluation);
  const fundingBlock = buildFundingStats(snapshot, evaluation);
  const varBlock = buildVarStats(evaluation);
  const trackingStats =
    trackingEntry !== null ? buildTrackingStats(trackingEntry, snapshot.markPrice) : [];

  const activeCandles: readonly OhlcCandle[] = hasSnapshotDailyCandles
    ? (snapshot.dailyCandles ?? [])
    : cachedEntry?.status === 'loaded'
      ? cachedEntry.candles
      : [];

  const chartEmptyMessage =
    cachedEntry?.status === 'error'
      ? 'No pudimos cargar las velas de Binance en este momento.'
      : 'Sin velas OHLC verificadas para esta temporalidad.';

  return (
    <ModalDialog
      isOpen
      title={title}
      description={`${snapshot.pair} · Binance`}
      placement="sheet"
      onClose={onClose}
    >
      <div className="space-y-4">
        <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-800/90 bg-slate-950/70 p-3">
          <div className="flex min-w-0 items-center gap-3">
            <CryptoIcon symbol={item.symbol} size="md" />
            <div className="min-w-0">
              <span className="inline-flex items-baseline gap-0.5 font-mono tabular-nums">
                <span className="text-xs text-slate-500">$</span>
                <span className="text-2xl font-bold tracking-tight text-slate-100">
                  {formatUsdPrice(snapshot.markPrice)}
                </span>
              </span>
              <span className="block text-[11px] text-slate-500">vs. cierre anterior</span>
            </div>
          </div>
          <ChangePill pct={dailyChangeRatio !== null ? dailyChangeRatio * 100 : null} size="md" />
        </div>

        <CandlestickChart
          candles={activeCandles}
          interval={interval}
          mode={chartMode}
          onSelectMode={setChartMode}
          formatPrice={(price) => `$${formatUsdPrice(price)}`}
          isLoading={needsRemoteFetch}
          emptyMessage={chartEmptyMessage}
          {...(loadCandles !== undefined ? { onSelectInterval: setInterval } : {})}
        />

        {trackingStats.length > 0 ? (
          <div className="space-y-2">
            <DetailStatList title="Tu seguimiento" stats={trackingStats} />
            {trackingEntry?.note !== undefined ? (
              <p className="rounded-lg border border-slate-800/80 bg-slate-950/60 px-3 py-2 text-[11px] text-slate-400">
                Nota: {trackingEntry.note}
              </p>
            ) : null}
          </div>
        ) : null}

        <div className="space-y-2 rounded-xl border border-slate-800/90 bg-slate-950/70 p-3">
          <StatusPill tone={signalMeta.tone} icon={signalMeta.Icon}>
            {signalMeta.label}
          </StatusPill>
          <p className="text-xs leading-relaxed text-slate-300">{evaluation.headline}</p>
        </div>

        <DetailStatList
          title="Régimen de mercado"
          stats={regimeBlock.stats}
          {...(regimeBlock.emptyMessage !== undefined
            ? { emptyMessage: regimeBlock.emptyMessage }
            : {})}
        />
        <DetailStatList
          title="Derivados · Funding e interés abierto"
          stats={fundingBlock.stats}
          {...(fundingBlock.emptyMessage !== undefined
            ? { emptyMessage: fundingBlock.emptyMessage }
            : {})}
        />
        <DetailStatList
          title="Riesgo asimétrico · VaR"
          stats={varBlock.stats}
          {...(varBlock.emptyMessage !== undefined ? { emptyMessage: varBlock.emptyMessage } : {})}
        />

        <div className="space-y-2">
          {onConfigureTracking !== undefined ? (
            <Button
              variant="primary"
              size="md"
              fullWidth
              onClick={() => {
                onConfigureTracking(item.symbol);
              }}
            >
              <Target className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>
                {trackingStats.length > 0 ? 'Editar seguimiento' : 'Configurar seguimiento'}
              </span>
            </Button>
          ) : null}

          {handleToggle !== undefined ? (
            <Button
              variant="secondary"
              size="md"
              fullWidth
              aria-pressed={trackedActive}
              onClick={() => {
                handleToggle(item.symbol);
              }}
            >
              <Bookmark
                className={`h-4 w-4 shrink-0 ${trackedActive ? 'fill-amber-400 text-amber-400' : ''}`}
                aria-hidden="true"
              />
              <span>{trackedActive ? 'Quitar de seguimiento' : 'Seguir moneda'}</span>
            </Button>
          ) : null}
        </div>

        <p className="flex items-start gap-1.5 text-[11px] leading-relaxed text-slate-500">
          <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>
            Actualizado {formatClockTime(snapshot.capturedAtMs)} · Análisis cuantitativo, no es una
            recomendación de inversión.
          </span>
        </p>
      </div>
    </ModalDialog>
  );
}
