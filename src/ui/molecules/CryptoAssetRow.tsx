import {
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  CheckCircle2,
  Clock,
  Minus,
  ShieldAlert,
  TrendingDown,
} from 'lucide-react';
import type {
  CryptoMarketSnapshot,
  CryptoRiskEvaluation,
  CryptoSignalLevel,
} from '@/domain/crypto/types';
import type { FundingCascadeLevel, MarketRegime } from '@/domain/math/cryptoRisk';
import { CryptoIcon, getCryptoMeta } from '@/ui/atoms/CryptoIcon';
import { MiniSparkline, type SparklineTrend } from '@/ui/atoms/MiniSparkline';
import { StatusPill, type StatusPillTone } from '@/ui/atoms/StatusPill';

export interface CryptoAssetRowProps {
  readonly symbol: string;
  readonly snapshot: CryptoMarketSnapshot | null;
  readonly evaluation: CryptoRiskEvaluation | null;
}

const SIGNAL_META: Readonly<
  Record<
    CryptoSignalLevel,
    {
      readonly label: string;
      readonly tone: StatusPillTone;
      readonly Icon: typeof CheckCircle2;
      readonly cardBorder: string;
    }
  >
> = {
  VIABLE_ENTRY: {
    label: 'Entrada viable',
    tone: 'success',
    Icon: CheckCircle2,
    cardBorder: 'border-emerald-700/45 hover:border-emerald-500/50',
  },
  WAIT: {
    label: 'Esperar',
    tone: 'neutral',
    Icon: Clock,
    cardBorder: 'border-slate-800/90 hover:border-slate-700',
  },
  CASCADE_WARNING: {
    label: 'Cascada',
    tone: 'warning',
    Icon: AlertTriangle,
    cardBorder: 'border-amber-600/45 hover:border-amber-500/50',
  },
  EXIT_PANIC: {
    label: 'Pánico',
    tone: 'danger',
    Icon: TrendingDown,
    cardBorder: 'border-rose-700/50 hover:border-rose-500/50',
  },
  BLOCKED: {
    label: 'Bloqueado',
    tone: 'danger',
    Icon: ShieldAlert,
    cardBorder: 'border-rose-700/45',
  },
};

const REGIME_LABELS: Readonly<Record<MarketRegime, string>> = {
  RANGE_LOW_VOL: 'Rango baja vol.',
  STRONG_TREND: 'Tendencia fuerte',
  PANIC_LIQUIDATION: 'Pánico / Liquidación',
};

const FUNDING_LABELS: Readonly<Record<FundingCascadeLevel, string>> = {
  NORMAL: 'Funding normal',
  ELEVATED: 'Funding/OI elevado',
  CASCADE_LONG_SQUEEZE: 'Riesgo Long Squeeze',
  CASCADE_SHORT_SQUEEZE: 'Riesgo Short Squeeze',
};

function formatUsdParts(price: number): { readonly integer: string; readonly decimals: string } {
  const decimals = price >= 100 ? 2 : price >= 1 ? 3 : 4;
  const formatted = new Intl.NumberFormat('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(price);
  const dotIndex = formatted.lastIndexOf('.');
  if (dotIndex === -1) {
    return { integer: formatted, decimals: '' };
  }
  return {
    integer: formatted.slice(0, dotIndex),
    decimals: formatted.slice(dotIndex),
  };
}

function formatPct(value: number): string {
  return `${(value * 100).toFixed(2)}%`;
}

function computeDailyChangePct(dailyCloses: readonly number[]): number | null {
  if (dailyCloses.length < 2) {
    return null;
  }
  const prev = dailyCloses[dailyCloses.length - 2];
  const curr = dailyCloses[dailyCloses.length - 1];
  if (
    prev === undefined ||
    curr === undefined ||
    !Number.isFinite(prev) ||
    !Number.isFinite(curr)
  ) {
    return null;
  }
  if (prev <= 0) {
    return null;
  }
  return (curr - prev) / prev;
}

function resolveSparklineTrend(dailyCloses: readonly number[]): SparklineTrend {
  const clean = dailyCloses.filter((value) => Number.isFinite(value)).slice(-24);
  if (clean.length < 2) {
    return 'flat';
  }
  const first = clean[0] ?? 0;
  const last = clean[clean.length - 1] ?? first;
  if (last - first > 1e-9) {
    return 'up';
  }
  if (first - last > 1e-9) {
    return 'down';
  }
  return 'flat';
}

export function CryptoAssetRow({ symbol, snapshot, evaluation }: CryptoAssetRowProps) {
  const assetMeta = getCryptoMeta(symbol);
  const hasDistinctName = assetMeta.name.toUpperCase() !== symbol.trim().toUpperCase();

  if (snapshot === null || evaluation === null) {
    return (
      <article
        data-symbol={symbol}
        className="flex items-center justify-between gap-2.5 rounded-xl border border-slate-800/90 bg-slate-950/75 p-3"
      >
        <div className="flex min-w-0 items-center gap-2.5">
          <CryptoIcon symbol={symbol} size="md" />
          <div className="min-w-0">
            <div className="flex items-baseline gap-1.5">
              <span className="font-mono text-sm font-semibold text-slate-100">{symbol}</span>
              {hasDistinctName ? (
                <span className="truncate text-[11px] text-slate-400">{assetMeta.name}</span>
              ) : null}
            </div>
            <p className="text-xs text-slate-500">Sin datos verificados</p>
          </div>
        </div>
        <StatusPill tone="danger" icon={ShieldAlert}>
          Bloqueado
        </StatusPill>
      </article>
    );
  }

  const signalMeta = SIGNAL_META[evaluation.signal];
  const regimeLabel =
    evaluation.regime.status === 'READY'
      ? REGIME_LABELS[evaluation.regime.regime]
      : 'Historial insuficiente';
  const fundingLabel =
    evaluation.fundingCascade !== null
      ? FUNDING_LABELS[evaluation.fundingCascade.level]
      : 'Sin funding';
  const fundingTone: StatusPillTone =
    evaluation.fundingCascade?.level === 'CASCADE_LONG_SQUEEZE' ||
    evaluation.fundingCascade?.level === 'CASCADE_SHORT_SQUEEZE'
      ? 'danger'
      : evaluation.fundingCascade?.level === 'ELEVATED'
        ? 'warning'
        : 'neutral';

  const var95Text =
    evaluation.varAsymmetry.status === 'READY'
      ? formatPct(evaluation.varAsymmetry.conservativeDownsideRiskPct)
      : '--';
  const var99Text =
    evaluation.varAsymmetry.status === 'READY'
      ? formatPct(
          Math.max(
            evaluation.varAsymmetry.parametricVaR99,
            evaluation.varAsymmetry.historicalVaR99,
          ),
        )
      : '--';
  const rrText =
    evaluation.varAsymmetry.status === 'READY' && evaluation.varAsymmetry.rewardToRiskRatio !== null
      ? `${evaluation.varAsymmetry.rewardToRiskRatio.toFixed(2)}:1`
      : '--';

  const priceParts = formatUsdParts(snapshot.markPrice);
  const dailyChangePct = computeDailyChangePct(snapshot.dailyCloses);
  const sparklineTrend = resolveSparklineTrend(snapshot.dailyCloses);

  const isUp = dailyChangePct !== null && dailyChangePct > 0.0001;
  const isDown = dailyChangePct !== null && dailyChangePct < -0.0001;
  const ChangeIcon = isUp ? ArrowUpRight : isDown ? ArrowDownRight : Minus;
  const changePillClass = isUp
    ? 'border-emerald-700/45 bg-emerald-950/50 text-emerald-300'
    : isDown
      ? 'border-rose-700/45 bg-rose-950/50 text-rose-300'
      : 'border-slate-800 bg-slate-900/80 text-slate-400';

  return (
    <article
      data-symbol={symbol}
      className={`overflow-hidden rounded-xl border bg-slate-950/85 transition-colors ${signalMeta.cardBorder}`}
    >
      <div className="space-y-2.5 p-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2.5">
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
              </div>
              <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
                <span className="inline-flex items-baseline gap-0.5 font-mono tabular-nums">
                  <span className="text-[11px] text-slate-500">$</span>
                  <span className="text-base font-bold tracking-tight text-slate-100">
                    {priceParts.integer}
                  </span>
                  {priceParts.decimals !== '' ? (
                    <span className="text-[11px] font-medium text-slate-400">
                      {priceParts.decimals}
                    </span>
                  ) : null}
                </span>
                {dailyChangePct !== null ? (
                  <span
                    className={`inline-flex items-center gap-0.5 rounded-md border px-1.5 py-0.5 font-mono text-[10px] font-semibold tabular-nums ${changePillClass}`}
                  >
                    <ChangeIcon className="h-3 w-3 shrink-0" aria-hidden="true" />
                    <span>
                      {dailyChangePct >= 0 ? '+' : ''}
                      {(dailyChangePct * 100).toFixed(2)}%
                    </span>
                  </span>
                ) : null}
              </div>
            </div>
          </div>

          <div className="flex shrink-0 flex-col items-end gap-1.5">
            <StatusPill tone={signalMeta.tone} icon={signalMeta.Icon}>
              {signalMeta.label}
            </StatusPill>
            <MiniSparkline
              values={snapshot.dailyCloses}
              trend={sparklineTrend}
              width={74}
              height={22}
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-400">
          <StatusPill tone="info">{regimeLabel}</StatusPill>
          <StatusPill tone={fundingTone}>{fundingLabel}</StatusPill>
        </div>
      </div>

      <div className="grid grid-cols-3 divide-x divide-slate-800/80 border-t border-slate-800/80 bg-slate-900/50 text-[11px]">
        <div className="px-2.5 py-2">
          <span className="block text-[10px] font-medium tracking-wider text-slate-500 uppercase">
            VaR 95%
          </span>
          <span className="font-mono font-medium text-slate-200 tabular-nums">{var95Text}</span>
        </div>
        <div className="px-2.5 py-2">
          <span className="block text-[10px] font-medium tracking-wider text-slate-500 uppercase">
            VaR 99%
          </span>
          <span className="font-mono font-medium text-slate-200 tabular-nums">{var99Text}</span>
        </div>
        <div className="px-2.5 py-2">
          <span className="block text-[10px] font-medium tracking-wider text-slate-500 uppercase">
            R:R (&gt;2.5:1)
          </span>
          <span
            className={`font-mono font-semibold tabular-nums ${
              evaluation.varAsymmetry.status === 'READY' &&
              evaluation.varAsymmetry.isAsymmetricallyViable
                ? 'text-emerald-400'
                : 'text-slate-300'
            }`}
          >
            {rrText}
          </span>
        </div>
      </div>
    </article>
  );
}
