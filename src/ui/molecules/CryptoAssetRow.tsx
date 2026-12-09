import { ShieldAlert, Star } from 'lucide-react';
import type { ReactNode } from 'react';
import type { CryptoMarketSnapshot, CryptoRiskEvaluation } from '@/domain/crypto/types';
import { ChangePill } from '@/ui/atoms/ChangePill';
import { CryptoIcon, getCryptoMeta } from '@/ui/atoms/CryptoIcon';
import { MiniSparkline } from '@/ui/atoms/MiniSparkline';
import {
  computeDailyChangeRatio,
  CRYPTO_SIGNAL_META,
  formatUsdPrice,
  resolveSparklineTrend,
} from '@/ui/formatters/cryptoDisplay';

export interface CryptoAssetRowProps {
  readonly symbol: string;
  readonly snapshot: CryptoMarketSnapshot | null;
  readonly evaluation: CryptoRiskEvaluation | null;
  readonly isFavorite?: boolean;
  /** When provided, the row body becomes a button that opens the detail sheet. */
  readonly onSelect?: (symbol: string) => void;
  readonly onToggleFavorite?: (symbol: string) => void;
}

function AssetIdentity({
  symbol,
  subtitle,
}: {
  readonly symbol: string;
  readonly subtitle: ReactNode;
}) {
  const assetMeta = getCryptoMeta(symbol);
  const hasDistinctName = assetMeta.name.toUpperCase() !== symbol.trim().toUpperCase();

  return (
    <div className="flex min-w-0 flex-1 items-center gap-3">
      <CryptoIcon symbol={symbol} size="md" />
      <div className="min-w-0">
        <div className="flex items-baseline gap-1.5">
          <span className="font-mono text-sm font-bold tracking-tight text-slate-100">
            {symbol}
          </span>
          {hasDistinctName ? (
            <span className="truncate text-[11px] font-medium text-slate-400">
              {assetMeta.name}
            </span>
          ) : null}
        </div>
        <div className="mt-0.5">{subtitle}</div>
      </div>
    </div>
  );
}

/**
 * TradingView-style watchlist row: only what you need to decide whether to look closer
 * (identity, price, daily change, signal, optional 1-tap star). Regime, funding/OI and
 * VaR live in CryptoDetailSheet.
 */
export function CryptoAssetRow({
  symbol,
  snapshot,
  evaluation,
  isFavorite = false,
  onSelect,
  onToggleFavorite,
}: CryptoAssetRowProps) {
  const favoriteButton =
    onToggleFavorite !== undefined ? (
      <button
        type="button"
        aria-label={isFavorite ? `Quitar ${symbol} de favoritas` : `Guardar ${symbol} en favoritas`}
        aria-pressed={isFavorite}
        onClick={() => {
          onToggleFavorite(symbol);
        }}
        className="mr-1 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-slate-800 hover:text-amber-300"
      >
        <Star
          className={`h-4 w-4 ${isFavorite ? 'fill-amber-400 text-amber-400' : 'text-slate-500'}`}
          aria-hidden="true"
        />
      </button>
    ) : null;

  const bodyClass = `flex min-w-0 flex-1 items-center gap-3 py-3 pl-3 text-left ${
    onToggleFavorite !== undefined ? 'pr-1' : 'pr-3'
  }`;

  if (snapshot === null || evaluation === null) {
    return (
      <article data-symbol={symbol} className="flex items-center">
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
        {favoriteButton}
      </article>
    );
  }

  const signalMeta = CRYPTO_SIGNAL_META[evaluation.signal];
  const SignalIcon = signalMeta.Icon;
  const dailyChangeRatio = computeDailyChangeRatio(snapshot.dailyCloses);

  const content = (
    <>
      <AssetIdentity
        symbol={symbol}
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
    <article data-symbol={symbol} className="flex items-center">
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
      {favoriteButton}
    </article>
  );
}
