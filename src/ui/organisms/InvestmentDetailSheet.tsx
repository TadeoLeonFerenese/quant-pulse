import { Info, Star } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import type { InvestmentChartPeriod, OhlcCandle } from '@/domain/charts/types';
import type { FetchResult } from '@/domain/integrity/ports';
import type { EvaluatedInvestmentAsset } from '@/domain/investments/types';
import type { MarketAssetKind } from '@/domain/math/investments';
import { Button } from '@/ui/atoms/Button';
import { ChangePill } from '@/ui/atoms/ChangePill';
import { StatusPill } from '@/ui/atoms/StatusPill';
import { getStockMeta, StockIcon } from '@/ui/atoms/StockIcon';
import { sliceCandlesByPeriod } from '@/ui/formatters/chartGeometry';
import {
  formatArs,
  formatArsWithSymbol,
  INVESTMENT_KIND_META,
  INVESTMENT_SIGNAL_META,
} from '@/ui/formatters/investmentDisplay';
import { AssetAreaChart } from '@/ui/molecules/AssetAreaChart';
import { DetailStatList, type DetailStatTone } from '@/ui/molecules/DetailStatList';
import { ModalDialog } from '@/ui/molecules/ModalDialog';

export type InvestmentHistoryLoader = (
  kind: MarketAssetKind,
  symbol: string,
) => Promise<FetchResult<readonly OhlcCandle[]>>;

export interface InvestmentDetailSheetProps {
  /** Selected asset; `null` keeps the sheet closed. */
  readonly asset: EvaluatedInvestmentAsset | null;
  readonly isFavorite?: boolean;
  readonly loadHistory?: InvestmentHistoryLoader;
  readonly onToggleFavorite?: (symbol: string) => void;
  readonly onClose: () => void;
}

type HistoryCacheEntry =
  | { readonly status: 'loaded'; readonly candles: readonly OhlcCandle[] }
  | { readonly status: 'error' };

const HIGH_SPREAD_PCT = 2.5;

/**
 * Detail view opened when tapping an investment row (TradingView "symbol details" pattern).
 * Loads historical daily OHLCV series on demand for CEDEARs, Acciones AR, and Bonos.
 */
export function InvestmentDetailSheet({
  asset,
  isFavorite = false,
  loadHistory,
  onToggleFavorite,
  onClose,
}: InvestmentDetailSheetProps) {
  const [period, setPeriod] = useState<InvestmentChartPeriod>('1M');
  const [historyCache, setHistoryCache] = useState<Readonly<Record<string, HistoryCacheEntry>>>({});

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

  const chartEmptyMessage = !supportsHistory
    ? 'Data912 solo provee cotización en vivo para LECAPs (sin serie histórica).'
    : cachedEntry?.status === 'error'
      ? 'No pudimos cargar el historial de precios en este momento.'
      : 'Sin suficientes ruedas históricas para graficar este activo.';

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
                  <span className="text-xs text-slate-500">$</span>
                  <span className="text-2xl font-bold tracking-tight text-slate-100">
                    {formatArs(quote.price)}
                  </span>
                </span>
              ) : (
                <span className="text-sm text-slate-400">Sin cotización</span>
              )}
              <span className="block text-[11px] text-slate-500">Variación diaria · en pesos</span>
            </div>
          </div>
          <ChangePill pct={quote.pctChange} size="md" />
        </div>

        {loadHistory !== undefined ? (
          <AssetAreaChart
            candles={visibleCandles}
            period={period}
            formatPrice={(price) => `$ ${formatArs(price)}`}
            isLoading={needsFetch}
            emptyMessage={chartEmptyMessage}
            onSelectPeriod={setPeriod}
          />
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
            { label: 'Compra (bid)', value: formatArsWithSymbol(quote.bid) },
            { label: 'Venta (ask)', value: formatArsWithSymbol(quote.ask) },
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

        {onToggleFavorite !== undefined ? (
          <Button
            variant="secondary"
            size="md"
            fullWidth
            aria-pressed={isFavorite}
            onClick={() => {
              onToggleFavorite(quote.symbol);
            }}
          >
            <Star
              className={`h-4 w-4 shrink-0 ${isFavorite ? 'fill-amber-400 text-amber-400' : ''}`}
              aria-hidden="true"
            />
            <span>{isFavorite ? 'Quitar de favoritas' : 'Guardar en favoritas'}</span>
          </Button>
        ) : null}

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
