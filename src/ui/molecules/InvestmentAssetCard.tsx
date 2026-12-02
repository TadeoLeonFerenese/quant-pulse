import {
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  CheckCircle2,
  Clock,
  Minus,
  ShieldAlert,
  Star,
  TrendingUp,
} from 'lucide-react';
import type { EvaluatedInvestmentAsset } from '@/domain/investments/types';
import type { MarketAssetSignalLevel } from '@/domain/math/investments';
import { StatusPill, type StatusPillTone } from '@/ui/atoms/StatusPill';

export interface InvestmentAssetCardProps {
  readonly asset: EvaluatedInvestmentAsset;
  readonly isFavorite?: boolean;
  readonly onToggleFavorite?: (symbol: string) => void;
}

const SIGNAL_META: Readonly<
  Record<
    MarketAssetSignalLevel,
    {
      readonly label: string;
      readonly tone: StatusPillTone;
      readonly Icon: typeof CheckCircle2;
      readonly border: string;
    }
  >
> = {
  OPPORTUNITY: {
    label: 'Buen punto',
    tone: 'success',
    Icon: CheckCircle2,
    border: 'border-emerald-700/45 hover:border-emerald-500/50',
  },
  TREND_UP: {
    label: 'Alcista',
    tone: 'info',
    Icon: TrendingUp,
    border: 'border-sky-700/45 hover:border-sky-500/50',
  },
  NEUTRAL: {
    label: 'En rango',
    tone: 'neutral',
    Icon: Minus,
    border: 'border-slate-800/90 hover:border-slate-700',
  },
  WAIT: {
    label: 'Esperar',
    tone: 'warning',
    Icon: Clock,
    border: 'border-amber-600/45 hover:border-amber-500/50',
  },
  CAUTION: {
    label: 'Cautela',
    tone: 'warning',
    Icon: AlertTriangle,
    border: 'border-amber-600/45 hover:border-amber-500/50',
  },
  BLOCKED: {
    label: 'Sin datos',
    tone: 'danger',
    Icon: ShieldAlert,
    border: 'border-rose-800/45',
  },
};

function formatArsParts(value: number): { readonly integer: string; readonly decimals: string } {
  const formatted = new Intl.NumberFormat('es-AR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value);
  const commaIdx = formatted.lastIndexOf(',');
  if (commaIdx === -1) {
    return { integer: formatted, decimals: '' };
  }
  return {
    integer: formatted.slice(0, commaIdx),
    decimals: formatted.slice(commaIdx),
  };
}

export function InvestmentAssetCard({
  asset,
  isFavorite = false,
  onToggleFavorite,
}: InvestmentAssetCardProps) {
  const { quote, evaluation } = asset;
  const meta = SIGNAL_META[evaluation.signal];

  const pct = quote.pctChange;
  const hasPct = pct !== null && Number.isFinite(pct);
  const isUp = hasPct && pct > 0.01;
  const isDown = hasPct && pct < -0.01;
  const ChangeIcon = isUp ? ArrowUpRight : isDown ? ArrowDownRight : Minus;
  const changeClass = isUp
    ? 'border-emerald-700/45 bg-emerald-950/50 text-emerald-300'
    : isDown
      ? 'border-rose-700/45 bg-rose-950/50 text-rose-300'
      : 'border-slate-800 bg-slate-900/80 text-slate-400';

  const priceParts = quote.price > 0 ? formatArsParts(quote.price) : null;

  return (
    <article
      data-investment-symbol={quote.symbol}
      className={`space-y-2 rounded-xl border bg-slate-950/85 p-3 transition-colors ${meta.border}`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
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
                className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-slate-500 transition-colors hover:bg-slate-800 hover:text-amber-300"
              >
                <Star
                  className={`h-3.5 w-3.5 ${
                    isFavorite ? 'fill-amber-400 text-amber-400' : 'text-slate-500'
                  }`}
                  aria-hidden="true"
                />
              </button>
            ) : null}
            <span className="font-mono text-sm font-bold text-slate-100">{quote.symbol}</span>
            <span className="rounded border border-slate-800 bg-slate-900 px-1.5 py-0.5 text-[10px] font-medium text-slate-400">
              {quote.kind}
            </span>
          </div>

          {priceParts !== null ? (
            <div className="mt-1 flex flex-wrap items-center gap-1.5">
              <span className="inline-flex items-baseline gap-0.5 font-mono tabular-nums">
                <span className="text-[11px] text-slate-500">$</span>
                <span className="text-base font-bold text-slate-100">{priceParts.integer}</span>
                {priceParts.decimals !== '' ? (
                  <span className="text-[11px] font-medium text-slate-400">
                    {priceParts.decimals}
                  </span>
                ) : null}
              </span>
              {hasPct ? (
                <span
                  className={`inline-flex items-center gap-0.5 rounded-md border px-1.5 py-0.5 font-mono text-[10px] font-semibold tabular-nums ${changeClass}`}
                >
                  <ChangeIcon className="h-3 w-3 shrink-0" aria-hidden="true" />
                  <span>
                    {pct >= 0 ? '+' : ''}
                    {pct.toFixed(2)}%
                  </span>
                </span>
              ) : null}
            </div>
          ) : (
            <p className="mt-1 text-xs text-slate-500">Cotización no disponible</p>
          )}
        </div>

        <StatusPill tone={meta.tone} icon={meta.Icon}>
          {meta.label}
        </StatusPill>
      </div>

      <p className="border-t border-slate-800/80 pt-2 text-xs leading-relaxed text-slate-300">
        {evaluation.plainSummary}
      </p>
    </article>
  );
}
