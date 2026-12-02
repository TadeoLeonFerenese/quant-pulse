import {
  AlertTriangle,
  CheckCircle2,
  Landmark,
  MinusCircle,
  ShieldAlert,
  SlidersHorizontal,
  TrendingUp,
} from 'lucide-react';
import type { IntegrityStatus } from '@/domain/integrity/types';
import type { InvestmentsSignalEvaluation } from '@/domain/investments/types';
import { Button } from '@/ui/atoms/Button';
import { StatusPill } from '@/ui/atoms/StatusPill';
import { InvestmentAssetCard } from '@/ui/molecules/InvestmentAssetCard';
import { SourceAttributionFooter } from '@/ui/molecules/SourceAttributionFooter';

export interface InvestmentsSectionProps {
  readonly evaluation: InvestmentsSignalEvaluation;
  readonly expectedMonthlyDevalPct: number;
  readonly isLoading?: boolean;
  readonly sourceStatus?: IntegrityStatus;
  readonly sourceCapturedAtMs?: number | null;
  readonly onChangeExpectedMonthlyDevalPct: (pct: number) => void;
  readonly onOpenManageModal: () => void;
}

const DEVAL_PRESETS: readonly { readonly label: string; readonly value: number }[] = [
  { label: '1% mes', value: 1 },
  { label: '2% mes', value: 2 },
  { label: '4% mes', value: 4 },
];

export function InvestmentsSection({
  evaluation,
  expectedMonthlyDevalPct,
  isLoading = false,
  sourceStatus,
  sourceCapturedAtMs = null,
  onChangeExpectedMonthlyDevalPct,
  onOpenManageModal,
}: InvestmentsSectionProps) {
  return (
    <div className="space-y-4">
      <section
        aria-label="Renta Fija y Tasas"
        className="h-fit space-y-3.5 rounded-2xl border border-slate-800 bg-slate-900/75 p-4 sm:p-5"
      >
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2.5">
            <span
              aria-hidden="true"
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-emerald-500/30 bg-emerald-500/12 text-emerald-400"
            >
              <Landmark className="h-4 w-4" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <h2 className="text-sm font-semibold text-slate-100 sm:text-base">
                Plazo Fijo y Renta Fija
              </h2>
              <p className="text-xs text-slate-400">
                ¿Conviene dejar pesos a tasa o cubrirse en dólar?
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            {DEVAL_PRESETS.map((preset) => (
              <Button
                key={preset.value}
                variant={expectedMonthlyDevalPct === preset.value ? 'primary' : 'secondary'}
                size="sm"
                aria-pressed={expectedMonthlyDevalPct === preset.value}
                onClick={() => {
                  onChangeExpectedMonthlyDevalPct(preset.value);
                }}
              >
                {preset.label}
              </Button>
            ))}
          </div>
        </div>

        {isLoading && !evaluation.canRecommend ? (
          <p className="rounded-xl border border-slate-800 bg-slate-950/60 p-3 text-xs text-slate-400">
            Sincronizando tasas y mercado...
          </p>
        ) : !evaluation.canRecommend ? (
          <div className="space-y-2 rounded-xl border border-rose-800/60 bg-rose-950/30 p-3.5">
            <StatusPill tone="danger" icon={ShieldAlert}>
              Bloqueado por integridad
            </StatusPill>
            <p className="text-xs text-rose-200">
              Sin cotizaciones verificadas de tasas y mercado todavía.
            </p>
          </div>
        ) : evaluation.bestPlazoFijo !== null &&
          evaluation.fixedIncomeEvaluation?.status === 'READY' ? (
          <div className="space-y-3 rounded-xl border border-slate-800/90 bg-slate-950/80 p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <span className="block text-[10px] font-medium tracking-wider text-slate-400 uppercase">
                  Mejor tasa bancaria hoy
                </span>
                <span className="text-sm font-semibold text-slate-100">
                  {evaluation.bestPlazoFijo.entity}
                </span>
              </div>
              {evaluation.fixedIncomeEvaluation.verdict === 'FAVORS_RATE' ? (
                <StatusPill tone="success" icon={CheckCircle2}>
                  Conviene Tasa
                </StatusPill>
              ) : evaluation.fixedIncomeEvaluation.verdict === 'FAVORS_DOLLAR' ? (
                <StatusPill tone="warning" icon={AlertTriangle}>
                  Conviene Dólar
                </StatusPill>
              ) : (
                <StatusPill tone="neutral" icon={MinusCircle}>
                  Empate
                </StatusPill>
              )}
            </div>

            <div className="grid grid-cols-3 gap-2 border-t border-slate-800/80 pt-2.5 text-xs">
              <div>
                <span className="block text-[10px] text-slate-500 uppercase">TNA</span>
                <span className="font-mono font-bold text-emerald-400 tabular-nums">
                  {evaluation.fixedIncomeEvaluation.tnaPct.toFixed(1)}%
                </span>
              </div>
              <div>
                <span className="block text-[10px] text-slate-500 uppercase">TEA</span>
                <span className="font-mono font-semibold text-slate-200 tabular-nums">
                  {evaluation.fixedIncomeEvaluation.teaPct.toFixed(1)}%
                </span>
              </div>
              <div>
                <span className="block text-[10px] text-slate-500 uppercase">Mensual</span>
                <span className="font-mono font-semibold text-slate-200 tabular-nums">
                  {evaluation.fixedIncomeEvaluation.monthlyYieldPct.toFixed(2)}%
                </span>
              </div>
            </div>

            <p className="border-t border-slate-800/80 pt-2 text-xs text-slate-300">
              {evaluation.fixedIncomeEvaluation.plainSummary}
            </p>
          </div>
        ) : (
          <p className="rounded-xl border border-slate-800 bg-slate-950/60 p-3 text-xs text-slate-400">
            Sin tasas de Plazo Fijo disponibles en este momento.
          </p>
        )}

        {evaluation.bonds.length > 0 ? (
          <div className="space-y-2 pt-1">
            <h3 className="text-xs font-medium tracking-wider text-slate-400 uppercase">
              Bonos soberanos (ARS)
            </h3>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {evaluation.bonds.map((asset) => (
                <InvestmentAssetCard key={asset.quote.symbol} asset={asset} />
              ))}
            </div>
          </div>
        ) : null}
      </section>

      <section
        aria-label="Empresas y CEDEARs"
        className="h-fit space-y-3.5 rounded-2xl border border-slate-800 bg-slate-900/75 p-4 sm:p-5"
      >
        <div className="flex items-start justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2.5">
            <span
              aria-hidden="true"
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-sky-500/30 bg-sky-500/12 text-sky-400"
            >
              <TrendingUp className="h-4 w-4" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <h2 className="text-sm font-semibold text-slate-100 sm:text-base">
                Empresas y CEDEARs
              </h2>
              <p className="text-xs text-slate-400">
                Precios en pesos y guía clara para saber cuándo mirar o esperar
              </p>
            </div>
          </div>
          <Button variant="secondary" size="sm" onClick={onOpenManageModal}>
            <SlidersHorizontal className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>Gestionar</span>
          </Button>
        </div>

        {evaluation.cedears.length > 0 ? (
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {evaluation.cedears.map((asset) => (
              <InvestmentAssetCard key={asset.quote.symbol} asset={asset} />
            ))}
          </div>
        ) : (
          <p className="rounded-xl border border-slate-800 bg-slate-950/60 p-3 text-xs text-slate-400">
            {isLoading
              ? 'Sincronizando CEDEARs...'
              : 'Esperando precios verificados de CEDEARs (NVDA, SONY, AAPL, SPY...).'}
          </p>
        )}

        <SourceAttributionFooter
          sources={[
            { name: 'ArgentinaDatos (BCRA)', url: 'https://argentinadatos.com' },
            { name: 'Data912 (BYMA)', url: 'https://data912.com' },
          ]}
          status={sourceStatus ?? (evaluation.canRecommend ? 'FRESH' : 'OFFLINE_EMPTY')}
          capturedAtMs={sourceCapturedAtMs}
          isSyncing={isLoading}
        />
      </section>
    </div>
  );
}
