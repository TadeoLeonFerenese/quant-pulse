import { AlertTriangle, CheckCircle2, Clock, ShieldAlert, TrendingDown } from 'lucide-react';
import type {
  CryptoMarketSnapshot,
  CryptoRiskEvaluation,
  CryptoSignalLevel,
} from '@/domain/crypto/types';
import type { FundingCascadeLevel, MarketRegime } from '@/domain/math/cryptoRisk';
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
    }
  >
> = {
  VIABLE_ENTRY: { label: 'Entrada viable', tone: 'success', Icon: CheckCircle2 },
  WAIT: { label: 'Esperar', tone: 'neutral', Icon: Clock },
  CASCADE_WARNING: { label: 'Cascada', tone: 'warning', Icon: AlertTriangle },
  EXIT_PANIC: { label: 'Pánico', tone: 'danger', Icon: TrendingDown },
  BLOCKED: { label: 'Bloqueado', tone: 'danger', Icon: ShieldAlert },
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

function formatUsdPrice(price: number): string {
  const decimals = price >= 100 ? 2 : price >= 1 ? 3 : 4;
  return `$${price.toFixed(decimals)}`;
}

function formatPct(value: number): string {
  return `${(value * 100).toFixed(2)}%`;
}

export function CryptoAssetRow({ symbol, snapshot, evaluation }: CryptoAssetRowProps) {
  if (snapshot === null || evaluation === null) {
    return (
      <div
        data-symbol={symbol}
        className="flex items-center justify-between gap-2 rounded-lg border border-slate-800 bg-slate-950/60 p-2.5"
      >
        <div className="min-w-0">
          <span className="font-mono text-sm font-semibold text-slate-100">{symbol}</span>
          <p className="text-xs text-slate-500">Sin datos verificados</p>
        </div>
        <StatusPill tone="danger" icon={ShieldAlert}>
          Bloqueado
        </StatusPill>
      </div>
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

  return (
    <div
      data-symbol={symbol}
      className="flex flex-col gap-2 rounded-lg border border-slate-800 bg-slate-950/60 p-2.5 sm:p-3"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-baseline gap-2">
          <span className="font-mono text-sm font-semibold text-slate-100">{symbol}</span>
          <span className="font-mono text-xs text-slate-300 tabular-nums">
            {formatUsdPrice(snapshot.markPrice)}
          </span>
        </div>
        <StatusPill tone={signalMeta.tone} icon={signalMeta.Icon}>
          {signalMeta.label}
        </StatusPill>
      </div>

      <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-400">
        <StatusPill tone="info">{regimeLabel}</StatusPill>
        <StatusPill tone={fundingTone}>{fundingLabel}</StatusPill>
      </div>

      <div className="grid grid-cols-3 gap-2 border-t border-slate-800/80 pt-2 text-[11px]">
        <div>
          <span className="block text-slate-500">VaR 95%</span>
          <span className="font-mono text-slate-200 tabular-nums">{var95Text}</span>
        </div>
        <div>
          <span className="block text-slate-500">VaR 99%</span>
          <span className="font-mono text-slate-200 tabular-nums">{var99Text}</span>
        </div>
        <div>
          <span className="block text-slate-500">R:R (&gt;2.5:1)</span>
          <span
            className={`font-mono font-medium tabular-nums ${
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
    </div>
  );
}
