import {
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  CheckCircle2,
  Minus,
  MinusCircle,
  Scale,
  ShieldAlert,
  TrendingUp,
} from 'lucide-react';
import type { IntegrityStatus } from '@/domain/integrity/types';
import type { FxQuoteMap, MacroSignalEvaluation, MacroTrafficLight } from '@/domain/macro/types';
import type { RollingGapZScoreResult, RollingWindowDays } from '@/domain/math/macroArbitrage';
import { Button } from '@/ui/atoms/Button';
import { StatusPill, type StatusPillTone } from '@/ui/atoms/StatusPill';
import { QuoteChip } from '@/ui/molecules/QuoteChip';
import { SourceAttributionFooter } from '@/ui/molecules/SourceAttributionFooter';

export interface MacroTrafficLightCardProps {
  readonly quotes: FxQuoteMap | null;
  readonly evaluation: MacroSignalEvaluation | null;
  readonly windowDays: RollingWindowDays;
  readonly isLoading?: boolean;
  readonly sourceStatus?: IntegrityStatus;
  readonly sourceCapturedAtMs?: number | null;
  readonly onChangeWindowDays: (days: RollingWindowDays) => void;
}

const LIGHT_META: Readonly<
  Record<
    MacroTrafficLight,
    {
      readonly label: string;
      readonly tone: StatusPillTone;
      readonly Icon: typeof CheckCircle2;
      readonly cardBorder: string;
      readonly calloutAccent: string;
      readonly iconTone: string;
    }
  >
> = {
  OPPORTUNITY: {
    label: 'Oportunidad',
    tone: 'success',
    Icon: CheckCircle2,
    cardBorder: 'border-emerald-700/50',
    calloutAccent: 'border-l-emerald-400 bg-emerald-950/20',
    iconTone: 'border-emerald-500/30 bg-emerald-500/12 text-emerald-400',
  },
  NEUTRAL: {
    label: 'Neutral',
    tone: 'neutral',
    Icon: MinusCircle,
    cardBorder: 'border-slate-800',
    calloutAccent: 'border-l-slate-600 bg-slate-950/60',
    iconTone: 'border-slate-700 bg-slate-800/80 text-slate-300',
  },
  CAUTION: {
    label: 'Cautela',
    tone: 'warning',
    Icon: AlertTriangle,
    cardBorder: 'border-amber-600/45',
    calloutAccent: 'border-l-amber-400 bg-amber-950/20',
    iconTone: 'border-amber-500/30 bg-amber-500/12 text-amber-300',
  },
  BLOCKED: {
    label: 'Bloqueado por integridad',
    tone: 'danger',
    Icon: ShieldAlert,
    cardBorder: 'border-rose-700/50',
    calloutAccent: 'border-l-rose-500 bg-rose-950/20',
    iconTone: 'border-rose-500/30 bg-rose-500/12 text-rose-400',
  },
};

function formatSignedPct(value: number | null): string {
  if (value === null || !Number.isFinite(value)) {
    return '--';
  }
  const pct = value * 100;
  return `${pct >= 0 ? '+' : ''}${pct.toFixed(2)}%`;
}

function formatZScore(zScore: number): string {
  if (!Number.isFinite(zScore)) {
    return zScore > 0 ? '+∞σ' : '-∞σ';
  }
  return `${zScore >= 0 ? '+' : ''}${zScore.toFixed(2)}σ`;
}

function renderSpreadTile(label: string, value: number | null) {
  const isFiniteVal = value !== null && Number.isFinite(value);
  const isPositive = isFiniteVal && value > 0.0001;
  const isNegative = isFiniteVal && value < -0.0001;
  const isWide = isFiniteVal && Math.abs(value) >= 0.05;

  const valueColor = isNegative ? 'text-emerald-400' : isWide ? 'text-amber-300' : 'text-slate-100';

  const TrendIcon = isPositive ? ArrowUpRight : isNegative ? ArrowDownRight : Minus;
  const iconColor = isNegative ? 'text-emerald-400' : isWide ? 'text-amber-400' : 'text-slate-500';

  return (
    <div className="flex items-center justify-between gap-2 rounded-xl border border-slate-800/90 bg-slate-950/75 px-3 py-2">
      <div className="min-w-0">
        <span className="block text-[10px] font-medium tracking-wider text-slate-400 uppercase">
          Brecha
        </span>
        <span className="text-xs font-medium text-slate-200">{label}</span>
      </div>
      <div className="flex items-center gap-1">
        <TrendIcon className={`h-3.5 w-3.5 shrink-0 ${iconColor}`} aria-hidden="true" />
        <span className={`font-mono text-sm font-semibold tabular-nums ${valueColor}`}>
          {formatSignedPct(value)}
        </span>
      </div>
    </div>
  );
}

function renderZScoreBlock(label: string, zResult: RollingGapZScoreResult) {
  if (zResult.status === 'INSUFFICIENT_HISTORY') {
    const progressPct = Math.min(
      100,
      Math.max(
        4,
        Math.round((zResult.availableSamples / Math.max(1, zResult.requiredSamples)) * 100),
      ),
    );

    return (
      <div className="space-y-1.5 rounded-xl border border-slate-800/80 bg-slate-950/70 px-3 py-2 text-xs">
        <div className="flex items-center justify-between gap-2">
          <span className="text-slate-300">{label}</span>
          <span className="font-mono text-[11px] text-slate-400 tabular-nums">
            {zResult.availableSamples}/{zResult.requiredSamples} muestras
          </span>
        </div>
        <div className="h-1 w-full overflow-hidden rounded-full bg-slate-800/90">
          <div
            className="h-full rounded-full bg-sky-500/70 transition-all"
            style={{ width: `${String(progressPct)}%` }}
          />
        </div>
      </div>
    );
  }

  if (zResult.status === 'INVALID_INPUT') {
    return (
      <div className="flex items-center justify-between gap-2 rounded-xl border border-slate-800/80 bg-slate-950/70 px-3 py-2 text-xs">
        <span className="text-slate-400">{label}</span>
        <span className="font-mono text-slate-500">Sin datos</span>
      </div>
    );
  }

  const isAnomaly = zResult.signal !== 'NORMAL';
  const probPct = `${(zResult.reversionProbability * 100).toFixed(1)}%`;
  const clampedZ = Number.isFinite(zResult.zScore)
    ? Math.max(-3, Math.min(3, zResult.zScore))
    : zResult.zScore > 0
      ? 3
      : -3;
  const markerLeftPct = ((clampedZ + 3) / 6) * 100;

  return (
    <div
      className={`flex flex-col gap-2 rounded-xl border px-3 py-2.5 text-xs ${
        isAnomaly
          ? 'border-emerald-700/60 bg-emerald-950/25'
          : 'border-slate-800/80 bg-slate-950/70'
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="font-medium text-slate-200">{label}</span>
        <span
          className={`font-mono font-semibold tabular-nums ${
            isAnomaly ? 'text-emerald-300' : 'text-slate-100'
          }`}
        >
          Z = {formatZScore(zResult.zScore)}
        </span>
      </div>

      <div className="relative h-1.5 w-full overflow-hidden rounded-full bg-slate-800/90">
        <div className="absolute inset-y-0 left-0 w-1/6 bg-emerald-500/20" />
        <div className="absolute inset-y-0 right-0 w-1/6 bg-emerald-500/20" />
        <div className="absolute inset-y-0 left-1/2 w-px bg-slate-600" />
        <div
          className={`absolute top-1/2 h-2.5 w-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full ${
            isAnomaly ? 'bg-emerald-400' : 'bg-sky-400'
          }`}
          style={{ left: `${markerLeftPct.toFixed(1)}%` }}
        />
      </div>

      {isAnomaly ? (
        <div className="flex flex-wrap items-center justify-between gap-1.5 text-[11px] text-emerald-300">
          <span className="inline-flex items-center gap-1 font-medium">
            <TrendingUp className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>Anomalía de convergencia (|Z| &gt; 2.0)</span>
          </span>
          <span className="font-mono tabular-nums">Prob. reversión {probPct}</span>
        </div>
      ) : null}
    </div>
  );
}

export function MacroTrafficLightCard({
  quotes,
  evaluation,
  windowDays,
  isLoading = false,
  sourceStatus,
  sourceCapturedAtMs = null,
  onChangeWindowDays,
}: MacroTrafficLightCardProps) {
  const showNeutralLoading = isLoading && quotes === null;
  const light: MacroTrafficLight = showNeutralLoading
    ? 'NEUTRAL'
    : (evaluation?.trafficLight ?? 'BLOCKED');
  const meta = LIGHT_META[light];
  const pillLabel = showNeutralLoading ? 'Sincronizando' : meta.label;
  const headline = showNeutralLoading
    ? 'Sincronizando cotizaciones verificadas...'
    : (evaluation?.headline ?? 'Esperando cotizaciones verificadas');

  return (
    <section
      aria-label="Semáforo Macro"
      className={`h-fit space-y-3.5 rounded-2xl border bg-slate-900/75 p-4 sm:p-5 ${meta.cardBorder}`}
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2.5">
          <span
            aria-hidden="true"
            className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border ${meta.iconTone}`}
          >
            <Scale className="h-4 w-4" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <h2 className="text-sm font-semibold text-slate-100 sm:text-base">Semáforo Macro</h2>
            <p className="text-xs text-slate-400">¿Conviene tasa o dólar?</p>
          </div>
        </div>
        <StatusPill tone={meta.tone} icon={meta.Icon}>
          {pillLabel}
        </StatusPill>
      </div>

      <p
        className={`rounded-r-lg border border-slate-800/80 border-l-2 px-3 py-2 text-xs text-slate-200 ${meta.calloutAccent}`}
      >
        {headline}
      </p>

      {quotes !== null ? (
        <div className="grid grid-cols-2 gap-2.5">
          <QuoteChip kind="MEP" label="MEP" bid={quotes.MEP.bid} ask={quotes.MEP.ask} />
          <QuoteChip kind="CCL" label="CCL" bid={quotes.CCL.bid} ask={quotes.CCL.ask} />
          <QuoteChip kind="BLUE" label="BLUE" bid={quotes.BLUE.bid} ask={quotes.BLUE.ask} />
          <QuoteChip kind="CRIPTO" label="CRIPTO" bid={quotes.CRIPTO.bid} ask={quotes.CRIPTO.ask} />
        </div>
      ) : (
        <p className="rounded-xl border border-slate-800 bg-slate-950/60 p-3 text-xs text-slate-400">
          Sin cotizaciones FX en caché todavía.
        </p>
      )}

      {evaluation !== null ? (
        <div className="space-y-2.5 border-t border-slate-800/80 pt-3">
          <div className="grid grid-cols-2 gap-2.5">
            {renderSpreadTile('Blue / MEP', evaluation.mepVsBlueSpreadPct)}
            {renderSpreadTile('Cripto / MEP', evaluation.mepVsCriptoSpreadPct)}
          </div>

          <div className="flex items-center justify-between gap-2 pt-0.5">
            <span className="text-xs font-medium text-slate-300">Z-Score de brechas</span>
            <div className="flex items-center gap-1.5">
              <Button
                variant={windowDays === 30 ? 'primary' : 'secondary'}
                size="sm"
                aria-pressed={windowDays === 30}
                onClick={() => {
                  onChangeWindowDays(30);
                }}
              >
                30d
              </Button>
              <Button
                variant={windowDays === 90 ? 'primary' : 'secondary'}
                size="sm"
                aria-pressed={windowDays === 90}
                onClick={() => {
                  onChangeWindowDays(90);
                }}
              >
                90d
              </Button>
            </div>
          </div>

          <div className="space-y-2">
            {renderZScoreBlock('Brecha Blue/MEP', evaluation.blueZScore)}
            {renderZScoreBlock('Brecha Cripto/MEP', evaluation.criptoZScore)}
          </div>
        </div>
      ) : null}

      <SourceAttributionFooter
        sources={[{ name: 'DolarApi', url: 'https://dolarapi.com' }]}
        status={sourceStatus ?? (quotes !== null ? 'FRESH' : 'OFFLINE_EMPTY')}
        capturedAtMs={sourceCapturedAtMs}
        isSyncing={isLoading}
      />
    </section>
  );
}
