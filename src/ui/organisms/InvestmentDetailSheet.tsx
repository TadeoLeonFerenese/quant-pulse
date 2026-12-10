import { Bookmark, Info, Target } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import type { InvestmentTrackingEntry } from '@/application/stores/useInvestmentsStore';
import type { InvestmentChartPeriod, OhlcCandle } from '@/domain/charts/types';
import type { FetchResult } from '@/domain/integrity/ports';
import type { EvaluatedInvestmentAsset } from '@/domain/investments/types';
import { evaluateCryptoTracking } from '@/domain/math/cryptoTracking';
import type { MarketAssetKind } from '@/domain/math/investments';
import { Button } from '@/ui/atoms/Button';
import { ChangePill } from '@/ui/atoms/ChangePill';
import { StatusPill } from '@/ui/atoms/StatusPill';
import { getStockMeta, StockIcon } from '@/ui/atoms/StockIcon';
import { sliceCandlesByPeriod } from '@/ui/formatters/chartGeometry';
import { formatSignedRatioPct } from '@/ui/formatters/cryptoDisplay';
import {
  formatArs,
  formatArsWithSymbol,
  formatInvestmentAmount,
  formatInvestmentSignedAmount,
  formatUsdInvestment,
  INVESTMENT_KIND_META,
  INVESTMENT_SIGNAL_META,
  resolveInvestmentCurrency,
  type InvestmentQuoteCurrency,
} from '@/ui/formatters/investmentDisplay';
import { AssetAreaChart, type InvestmentChartMode } from '@/ui/molecules/AssetAreaChart';
import {
  DetailStatList,
  type DetailStat,
  type DetailStatTone,
} from '@/ui/molecules/DetailStatList';
import { ModalDialog } from '@/ui/molecules/ModalDialog';

export type InvestmentHistoryLoader = (
  kind: MarketAssetKind,
  symbol: string,
) => Promise<FetchResult<readonly OhlcCandle[]>>;

export interface InvestmentDetailSheetProps {
  /** Selected asset; `null` keeps the sheet closed. */
  readonly asset: EvaluatedInvestmentAsset | null;
  readonly isTracked?: boolean;
  /** Legacy alias for `isTracked`. */
  readonly isFavorite?: boolean;
  readonly trackingEntry?: InvestmentTrackingEntry | null;
  readonly loadHistory?: InvestmentHistoryLoader;
  readonly onToggleTrack?: (symbol: string) => void;
  /** Legacy alias for `onToggleTrack`. */
  readonly onToggleFavorite?: (symbol: string) => void;
  readonly onConfigureTracking?: (asset: EvaluatedInvestmentAsset) => void;
  readonly onClose: () => void;
}

type HistoryCacheEntry =
  | { readonly status: 'loaded'; readonly candles: readonly OhlcCandle[] }
  | { readonly status: 'error' };

const HIGH_SPREAD_PCT = 2.5;

function buildTrackingStats(
  entry: InvestmentTrackingEntry,
  price: number,
  currency: InvestmentQuoteCurrency,
): readonly DetailStat[] {
  const metrics = evaluateCryptoTracking(entry, price);
  if (metrics === null) {
    return [];
  }

  const stats: DetailStat[] = [];
  if (metrics.entryPrice !== null) {
    stats.push({
      label: 'Precio de entrada',
      value: formatInvestmentAmount(metrics.entryPrice, currency),
    });
  }
  if (metrics.quantity !== null) {
    stats.push({ label: 'Cantidad', value: `${String(metrics.quantity)} ${entry.symbol}` });
  }
  if (metrics.currentValueUsd !== null) {
    stats.push({
      label: 'Valor actual',
      value: formatInvestmentAmount(metrics.currentValueUsd, currency),
    });
  }
  if (metrics.pnlUsd !== null && metrics.pnlPct !== null) {
    stats.push({
      label: 'P&L en vivo',
      value: `${formatInvestmentSignedAmount(metrics.pnlUsd, currency)} (${formatSignedRatioPct(metrics.pnlPct)})`,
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
      value: formatInvestmentAmount(metrics.targetPrice, currency),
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
      value: formatInvestmentAmount(metrics.stopLossPrice, currency),
      tone: metrics.alertStatus === 'STOP_HIT' ? 'negative' : 'default',
      ...(dist !== undefined ? { hint: dist } : {}),
    });
  }
  return stats;
}

/**
 * Detail view opened when tapping an investment row (TradingView "symbol details" pattern).
 * Loads historical daily OHLCV series on demand for CEDEARs, Acciones AR, and Bonos,
 * with Línea / Velas toggle and local tracking summary.
 */
export function InvestmentDetailSheet({
  asset,
  isTracked,
  isFavorite,
  trackingEntry = null,
  loadHistory,
  onToggleTrack,
  onToggleFavorite,
  onConfigureTracking,
  onClose,
}: InvestmentDetailSheetProps) {
  const [period, setPeriod] = useState<InvestmentChartPeriod>('1M');
  const [chartMode, setChartMode] = useState<InvestmentChartMode>('area');
  const [historyCache, setHistoryCache] = useState<Readonly<Record<string, HistoryCacheEntry>>>({});

  const trackedActive = isTracked ?? isFavorite ?? trackingEntry !== null;
  const handleToggle = onToggleTrack ?? onToggleFavorite;

  const kind = asset?.quote.kind ?? null;
  const symbol = asset?.quote.symbol ?? null;
  const supportsHistory = kind !== null && kind !== 'LECAP';
  const cacheKey = kind !== null && symbol !== null ? `${kind}:${symbol}` : null;
  const cachedEntry = cacheKey !== null ? historyCache[cacheKey] : undefined;

  const needsFetch =
    asset !== null && supportsHistory && loadHistory !== undefined && cachedEntry === undefined;

  useEffect(() => {
    if (!needsFetch || symbol === null || cacheKey === null) {
      return;
    }

    let cancelled = false;
    void loadHistory(kind, symbol).then((result) => {
      if (cancelled) return;
      setHistoryCache((prev) => ({
        ...prev,
        [cacheKey]: result.ok ? { status: 'loaded', candles: result.data } : { status: 'error' },
      }));
    });

    return () => {
      cancelled = true;
    };
  }, [cacheKey, kind, loadHistory, needsFetch, symbol]);

  const visibleCandles = useMemo<readonly OhlcCandle[]>(() => {
    if (cachedEntry?.status !== 'loaded') {
      return [];
    }
    return sliceCandlesByPeriod(cachedEntry.candles, period);
  }, [cachedEntry, period]);

  if (asset === null) {
    return null;
  }

  const { quote, evaluation } = asset;
  const currency = resolveInvestmentCurrency(quote.symbol, quote.kind);
  const kindMeta = INVESTMENT_KIND_META[quote.kind];
  const stockMeta = getStockMeta(quote.symbol, quote.kind);
  const hasDistinctName = stockMeta.name.toUpperCase() !== quote.symbol.trim().toUpperCase();
  const title = hasDistinctName ? `${quote.symbol} · ${stockMeta.name}` : quote.symbol;
  const signalMeta = INVESTMENT_SIGNAL_META[evaluation.signal];
  const hasPrice = Number.isFinite(quote.price) && quote.price > 0;
  const spread = evaluation.spreadPct;
  const hasSpread = spread !== null && Number.isFinite(spread);
  const spreadTone: DetailStatTone = !hasSpread
    ? 'muted'
    : spread > HIGH_SPREAD_PCT
      ? 'warning'
      : 'default';

  const trackingStats =
    trackingEntry !== null && hasPrice
      ? buildTrackingStats(trackingEntry, quote.price, currency)
      : [];

  const chartEmptyMessage = !supportsHistory
    ? 'Data912 solo provee cotización en vivo para LECAPs (sin serie histórica).'
    : cachedEntry?.status === 'error'
      ? 'No pudimos cargar el historial de precios en este momento.'
      : 'Sin suficientes ruedas históricas para graficar este activo.';

  const formatQuotePrice = (value: number): string =>
    currency === 'USD' ? `US$ ${formatUsdInvestment(value)}` : `$ ${formatArs(value)}`;

  return (
    <ModalDialog
      isOpen
      title={title}
      description={`${kindMeta.label} · BYMA`}
      placement="sheet"
      onClose={onClose}
    >
      <div className="space-y-4">
        <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-800/90 bg-slate-950/70 p-3">
          <div className="flex min-w-0 items-center gap-3">
            <StockIcon symbol={quote.symbol} kind={quote.kind} size="md" />
            <div className="min-w-0">
              {hasPrice ? (
                <span className="inline-flex items-baseline gap-0.5 font-mono tabular-nums">
                  <span className="text-xs text-slate-500">{currency === 'USD' ? 'US$' : '$'}</span>
                  <span className="text-2xl font-bold tracking-tight text-slate-100">
                    {currency === 'USD' ? formatUsdInvestment(quote.price) : formatArs(quote.price)}
                  </span>
                </span>
              ) : (
                <span className="text-sm text-slate-400">Sin cotización</span>
              )}
              <span className="block text-[11px] text-slate-500">
                Variación diaria · {currency === 'USD' ? 'en dólares' : 'en pesos'}
              </span>
            </div>
          </div>
          <ChangePill pct={quote.pctChange} size="md" />
        </div>

        {loadHistory !== undefined ? (
          <AssetAreaChart
            candles={visibleCandles}
            period={period}
            mode={chartMode}
            onSelectMode={setChartMode}
            formatPrice={formatQuotePrice}
            isLoading={needsFetch}
            emptyMessage={chartEmptyMessage}
            onSelectPeriod={setPeriod}
          />
        ) : null}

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
          <p className="text-xs leading-relaxed text-slate-300">{evaluation.plainSummary}</p>
        </div>

        <DetailStatList
          title="Puntas de mercado"
          stats={[
            {
              label: 'Compra (bid)',
              value:
                currency === 'USD'
                  ? quote.bid !== null && quote.bid > 0
                    ? `US$ ${formatUsdInvestment(quote.bid)}`
                    : '--'
                  : formatArsWithSymbol(quote.bid),
            },
            {
              label: 'Venta (ask)',
              value:
                currency === 'USD'
                  ? quote.ask !== null && quote.ask > 0
                    ? `US$ ${formatUsdInvestment(quote.ask)}`
                    : '--'
                  : formatArsWithSymbol(quote.ask),
            },
            {
              label: 'Spread',
              hint: 'Diferencia entre compra y venta: cuanto menor, mejor',
              value: hasSpread ? `${spread.toFixed(2)}%` : '--',
              tone: spreadTone,
            },
          ]}
        />

        <section aria-label="Sobre este instrumento" className="space-y-2">
          <h3 className="text-[11px] font-semibold tracking-wider text-slate-500 uppercase">
            Sobre este instrumento
          </h3>
          <p className="rounded-xl border border-slate-800/90 bg-slate-950/60 p-3 text-xs leading-relaxed text-slate-300">
            {kindMeta.explanation}
          </p>
        </section>

        <div className="space-y-2">
          {onConfigureTracking !== undefined ? (
            <Button
              variant="primary"
              size="md"
              fullWidth
              onClick={() => {
                onConfigureTracking(asset);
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
                handleToggle(quote.symbol);
              }}
            >
              <Bookmark
                className={`h-4 w-4 shrink-0 ${trackedActive ? 'fill-amber-400 text-amber-400' : ''}`}
                aria-hidden="true"
              />
              <span>{trackedActive ? 'Quitar de seguimiento' : 'Seguir activo'}</span>
            </Button>
          ) : null}
        </div>

        <p className="flex items-start gap-1.5 text-[11px] leading-relaxed text-slate-500">
          <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>
            Fuente: Data912 (BYMA) · Análisis cuantitativo, no es una recomendación de inversión.
          </span>
        </p>
      </div>
    </ModalDialog>
  );
}
