import { AlertTriangle, CheckCircle2, MinusCircle, ShieldAlert, TrendingUp } from 'lucide-react';
import type { FxQuoteMap, MacroSignalEvaluation, MacroTrafficLight } from '@/domain/macro/types';
import type { RollingGapZScoreResult, RollingWindowDays } from '@/domain/math/macroArbitrage';
import { Button } from '@/ui/atoms/Button';
import { StatusPill, type StatusPillTone } from '@/ui/atoms/StatusPill';
import { QuoteChip } from '@/ui/molecules/QuoteChip';

export interface MacroTrafficLightCardProps {
  readonly quotes: FxQuoteMap | null;
  readonly evaluation: MacroSignalEvaluation | null;
  readonly windowDays: RollingWindowDays;
  readonly onChangeWindowDays: (days: RollingWindowDays) => void;
}

const LIGHT_META: Readonly<
  Record<
    MacroTrafficLight,
    {
      readonly label: string;
      readonly tone: StatusPillTone;
      readonly Icon: typeof CheckCircle2;
    }
  >
> = {
  OPPORTUNITY: { label: 'Oportunidad', tone: 'success', Icon: CheckCircle2 },
  NEUTRAL: { label: 'Neutral', tone: 'neutral', Icon: MinusCircle },
  CAUTION: { label: 'Cautela', tone: 'warning', Icon: AlertTriangle },
  BLOCKED: { label: 'Bloqueado por integridad', tone: 'danger', Icon: ShieldAlert },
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

function renderZScoreBlock(label: string, zResult: RollingGapZScoreResult) {
  if (zResult.status === 'INSUFFICIENT_HISTORY') {
    return (
      <div className="flex items-center justify-between gap-2 rounded-lg border border-slate-800/80 bg-slate-950/60 px-2.5 py-2 text-xs">
        <span className="text-slate-400">{label}</span>
        <span className="font-mono text-slate-300 tabular-nums">
          {zResult.availableSamples}/{zResult.requiredSamples} muestras
        </span>
      </div>
    );
  }

  if (zResult.status === 'INVALID_INPUT') {
    return (
      <div className="flex items-center justify-between gap-2 rounded-lg border border-slate-800/80 bg-slate-950/60 px-2.5 py-2 text-xs">
        <span className="text-slate-400">{label}</span>
        <span className="font-mono text-slate-500">Sin datos</span>
      </div>
    );
  }

  const isAnomaly = zResult.signal !== 'NORMAL';
  const probPct = `${(zResult.reversionProbability * 100).toFixed(1)}%`;

  return (
    <div
      className={`flex flex-col gap-1.5 rounded-lg border px-2.5 py-2 text-xs ${
        isAnomaly
          ? 'border-emerald-700/60 bg-emerald-950/30'
          : 'border-slate-800/80 bg-slate-950/60'
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-slate-300">{label}</span>
        <span className="font-mono font-semibold text-slate-100 tabular-nums">
          Z = {formatZScore(zResult.zScore)}
        </span>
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
  onChangeWindowDays,
}: MacroTrafficLightCardProps) {
  const light: MacroTrafficLight = evaluation?.trafficLight ?? 'BLOCKED';
  const meta = LIGHT_META[light];
  const headline = evaluation?.headline ?? 'Esperando cotizaciones verificadas';

  return (
    <section
      aria-label="Semáforo Macro"
      className="h-fit space-y-3 rounded-xl border border-slate-800 bg-slate-900/70 p-3.5 sm:p-5"
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h2 className="text-sm font-semibold text-slate-100 sm:text-base">Semáforo Macro</h2>
          <p className="text-xs text-slate-400">¿Conviene tasa o dólar?</p>
        </div>
        <StatusPill tone={meta.tone} icon={meta.Icon}>
          {meta.label}
        </StatusPill>
      </div>

      <p className="text-xs text-slate-300">{headline}</p>

      {quotes !== null ? (
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <QuoteChip label="MEP" bid={quotes.MEP.bid} ask={quotes.MEP.ask} />
          <QuoteChip label="CCL" bid={quotes.CCL.bid} ask={quotes.CCL.ask} />
          <QuoteChip label="BLUE" bid={quotes.BLUE.bid} ask={quotes.BLUE.ask} />
          <QuoteChip label="CRIPTO" bid={quotes.CRIPTO.bid} ask={quotes.CRIPTO.ask} />
        </div>
      ) : (
        <p className="rounded-lg border border-slate-800 bg-slate-950/60 p-3 text-xs text-slate-400">
          Sin cotizaciones FX en caché todavía.
        </p>
      )}

      {evaluation !== null ? (
        <div className="space-y-2 border-t border-slate-800/80 pt-2.5">
          <div className="grid grid-cols-2 gap-2 text-xs">
            <div className="flex items-center justify-between rounded-lg bg-slate-950/60 px-2.5 py-1.5">
              <span className="text-slate-400">Blue / MEP</span>
              <span className="font-mono font-medium text-slate-100 tabular-nums">
                {formatSignedPct(evaluation.mepVsBlueSpreadPct)}
              </span>
            </div>
            <div className="flex items-center justify-between rounded-lg bg-slate-950/60 px-2.5 py-1.5">
              <span className="text-slate-400">Cripto / MEP</span>
              <span className="font-mono font-medium text-slate-100 tabular-nums">
                {formatSignedPct(evaluation.mepVsCriptoSpreadPct)}
              </span>
            </div>
          </div>

          <div className="flex items-center justify-between gap-2 pt-1">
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

          <div className="space-y-1.5">
            {renderZScoreBlock('Brecha Blue/MEP', evaluation.blueZScore)}
            {renderZScoreBlock('Brecha Cripto/MEP', evaluation.criptoZScore)}
          </div>
        </div>
      ) : null}
    </section>
  );
}
