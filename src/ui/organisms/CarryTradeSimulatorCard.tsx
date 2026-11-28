import { AlertTriangle, CheckCircle2, MinusCircle, ShieldAlert } from 'lucide-react';
import { useState } from 'react';
import type { DollarKind, FxQuoteMap } from '@/domain/macro/types';
import {
  simulateCarryTrade,
  type CarryCurrency,
  type CarryTradeVerdict,
} from '@/domain/math/macroArbitrage';
import { FormInput } from '@/ui/atoms/FormInput';
import { FormSelect } from '@/ui/atoms/FormSelect';
import { StatusPill, type StatusPillTone } from '@/ui/atoms/StatusPill';

export interface CarrySimulatorFormValues {
  readonly amount: string;
  readonly currency: CarryCurrency;
  readonly fxKind: DollarKind;
  readonly rateKind: 'TNA' | 'TEA';
  readonly annualRatePct: string;
  readonly horizonDays: string;
  readonly expectedDevaluationPct: string;
  readonly brokerFeePct: string;
  readonly slippagePct: string;
}

export const DEFAULT_CARRY_SIMULATOR_VALUES: CarrySimulatorFormValues = {
  amount: '1000',
  currency: 'USD',
  fxKind: 'MEP',
  rateKind: 'TNA',
  annualRatePct: '48',
  horizonDays: '30',
  expectedDevaluationPct: '0.83',
  brokerFeePct: '0.5',
  slippagePct: '0.2',
};

export interface CarryTradeSimulatorCardProps {
  readonly quotes: FxQuoteMap | null;
  readonly canRecommend: boolean;
  readonly values?: CarrySimulatorFormValues;
  readonly onChangeValues?: (next: CarrySimulatorFormValues) => void;
}

const VERDICT_META: Readonly<
  Record<
    CarryTradeVerdict,
    {
      readonly label: string;
      readonly tone: StatusPillTone;
      readonly Icon: typeof CheckCircle2;
    }
  >
> = {
  FAVORS_CARRY: { label: 'Conviene Tasa', tone: 'success', Icon: CheckCircle2 },
  FAVORS_DOLLAR: { label: 'Conviene Dólar', tone: 'warning', Icon: AlertTriangle },
  NEUTRAL: { label: 'Neutral', tone: 'neutral', Icon: MinusCircle },
};

function parseInputNumber(raw: string): number {
  const trimmed = raw.trim();
  if (trimmed.length === 0) {
    return Number.NaN;
  }
  return Number(trimmed);
}

function formatMoney(value: number, prefix: string): string {
  const formatted = new Intl.NumberFormat('es-AR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value);
  return `${prefix}${formatted}`;
}

export function CarryTradeSimulatorCard({
  quotes,
  canRecommend,
  values: controlledValues,
  onChangeValues,
}: CarryTradeSimulatorCardProps) {
  const [internalValues, setInternalValues] = useState<CarrySimulatorFormValues>(
    DEFAULT_CARRY_SIMULATOR_VALUES,
  );

  const values = controlledValues ?? internalValues;
  const updateField = <K extends keyof CarrySimulatorFormValues>(
    key: K,
    nextVal: CarrySimulatorFormValues[K],
  ) => {
    const next: CarrySimulatorFormValues = { ...values, [key]: nextVal };
    if (onChangeValues !== undefined) {
      onChangeValues(next);
    } else {
      setInternalValues(next);
    }
  };

  const entryUsdRate = quotes !== null ? quotes[values.fxKind].ask : Number.NaN;

  const result = simulateCarryTrade({
    amount: parseInputNumber(values.amount),
    currency: values.currency,
    rateKind: values.rateKind,
    annualRatePct: parseInputNumber(values.annualRatePct),
    horizonDays: parseInputNumber(values.horizonDays),
    entryUsdRate,
    expectedDevaluationPct: parseInputNumber(values.expectedDevaluationPct),
    brokerFeePct: parseInputNumber(values.brokerFeePct),
    slippagePct: parseInputNumber(values.slippagePct),
  });

  return (
    <section
      aria-label="Simulador de Carry Trade"
      className="h-fit space-y-4 rounded-xl border border-slate-800 bg-slate-900/70 p-3.5 sm:p-5"
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h2 className="text-sm font-semibold text-slate-100 sm:text-base">
            Simulador Carry Trade / Rulo
          </h2>
          <p className="text-xs text-slate-400">
            Rendimiento neto en USD descontando comisiones y slippage
          </p>
        </div>

        {!canRecommend ? (
          <StatusPill tone="danger" icon={ShieldAlert}>
            Bloqueado por integridad
          </StatusPill>
        ) : result !== null ? (
          (() => {
            const meta = VERDICT_META[result.verdict];
            return (
              <StatusPill tone={meta.tone} icon={meta.Icon}>
                {meta.label}
              </StatusPill>
            );
          })()
        ) : (
          <StatusPill tone="neutral">Sin resultado</StatusPill>
        )}
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <FormInput
          id="carry-capital"
          label="Capital"
          type="number"
          inputMode="decimal"
          value={values.amount}
          suffix={values.currency}
          onChange={(event) => {
            updateField('amount', event.target.value);
          }}
        />
        <FormSelect
          id="carry-currency"
          label="Moneda"
          value={values.currency}
          options={[
            { value: 'USD', label: 'USD' },
            { value: 'ARS', label: 'ARS' },
          ]}
          onChange={(val) => {
            updateField('currency', val === 'ARS' ? 'ARS' : 'USD');
          }}
        />
        <FormSelect
          id="carry-fx-kind"
          label="Dólar referencia"
          value={values.fxKind}
          options={[
            { value: 'MEP', label: 'MEP' },
            { value: 'CCL', label: 'CCL' },
            { value: 'BLUE', label: 'BLUE' },
            { value: 'CRIPTO', label: 'CRIPTO' },
          ]}
          onChange={(val) => {
            if (val === 'MEP' || val === 'CCL' || val === 'BLUE' || val === 'CRIPTO') {
              updateField('fxKind', val);
            }
          }}
        />
        <FormSelect
          id="carry-rate-kind"
          label="Tipo de tasa"
          value={values.rateKind}
          options={[
            { value: 'TNA', label: 'TNA' },
            { value: 'TEA', label: 'TEA' },
          ]}
          onChange={(val) => {
            updateField('rateKind', val === 'TEA' ? 'TEA' : 'TNA');
          }}
        />
        <FormInput
          id="carry-annual-rate"
          label="Tasa anual"
          type="number"
          inputMode="decimal"
          value={values.annualRatePct}
          suffix="%"
          onChange={(event) => {
            updateField('annualRatePct', event.target.value);
          }}
        />
        <FormInput
          id="carry-horizon"
          label="Plazo"
          type="number"
          inputMode="numeric"
          value={values.horizonDays}
          suffix="días"
          onChange={(event) => {
            updateField('horizonDays', event.target.value);
          }}
        />
        <FormInput
          id="carry-devaluation"
          label="Devaluación esperada"
          type="number"
          inputMode="decimal"
          value={values.expectedDevaluationPct}
          suffix="%"
          onChange={(event) => {
            updateField('expectedDevaluationPct', event.target.value);
          }}
        />
        <FormInput
          id="carry-broker-fee"
          label="Comisión broker"
          type="number"
          inputMode="decimal"
          value={values.brokerFeePct}
          suffix="%"
          onChange={(event) => {
            updateField('brokerFeePct', event.target.value);
          }}
        />
        <FormInput
          id="carry-slippage"
          label="Slippage"
          type="number"
          inputMode="decimal"
          value={values.slippagePct}
          suffix="%"
          onChange={(event) => {
            updateField('slippagePct', event.target.value);
          }}
        />
      </div>

      {!canRecommend ? (
        <p className="rounded-lg border border-rose-800/60 bg-rose-950/30 p-3 text-xs text-rose-200">
          El veredicto está bloqueado hasta verificar cotizaciones frescas de DolarApi.
        </p>
      ) : result === null ? (
        <p className="rounded-lg border border-slate-800 bg-slate-950/60 p-3 text-xs text-slate-400">
          Ingresá parámetros válidos (capital, plazo y comisiones menores a 100%) para calcular.
        </p>
      ) : (
        <div className="grid grid-cols-2 gap-2 border-t border-slate-800/80 pt-3 sm:grid-cols-4">
          <div className="rounded-lg border border-slate-800 bg-slate-950/60 p-2.5">
            <span className="block text-[11px] text-slate-400">Ganancia neta ARS</span>
            <span className="font-mono text-sm font-semibold text-slate-100 tabular-nums">
              {formatMoney(result.netProfitArs, '$')}
            </span>
          </div>
          <div className="rounded-lg border border-slate-800 bg-slate-950/60 p-2.5">
            <span className="block text-[11px] text-slate-400">Ganancia neta USD</span>
            <span
              className={`font-mono text-sm font-semibold tabular-nums ${
                result.netProfitUsd >= 0 ? 'text-emerald-400' : 'text-rose-400'
              }`}
            >
              {formatMoney(result.netProfitUsd, 'US$')}
            </span>
          </div>
          <div className="rounded-lg border border-slate-800 bg-slate-950/60 p-2.5">
            <span className="block text-[11px] text-slate-400">Retorno neto USD</span>
            <span
              className={`font-mono text-sm font-semibold tabular-nums ${
                result.netReturnUsdPct >= 0 ? 'text-emerald-400' : 'text-rose-400'
              }`}
            >
              {(result.netReturnUsdPct * 100).toFixed(2)}%
            </span>
          </div>
          <div className="rounded-lg border border-slate-800 bg-slate-950/60 p-2.5">
            <span className="block text-[11px] text-slate-400">Dólar equilibrio</span>
            <span className="font-mono text-sm font-semibold text-slate-100 tabular-nums">
              {formatMoney(result.breakEvenExitUsdRate, '$')}
            </span>
          </div>
        </div>
      )}
    </section>
  );
}
