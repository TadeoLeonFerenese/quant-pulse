import { ChevronRight, Gauge, Info } from 'lucide-react';
import { useState } from 'react';
import {
  computeFearGreedDelta,
  type CryptoFearGreedSnapshot,
  type FearGreedPoint,
  type FearGreedZone,
} from '@/domain/crypto/fearGreed';
import { MiniSparkline } from '@/ui/atoms/MiniSparkline';
import { StatusPill, type StatusPillTone } from '@/ui/atoms/StatusPill';
import { formatClockTime } from '@/ui/formatters/cryptoDisplay';
import {
  DetailStatList,
  type DetailStat,
  type DetailStatTone,
} from '@/ui/molecules/DetailStatList';
import { ModalDialog } from '@/ui/molecules/ModalDialog';

export interface FearGreedThermometerProps {
  readonly snapshot: CryptoFearGreedSnapshot | null;
  readonly isLoading?: boolean;
}

interface ZoneMeta {
  readonly label: string;
  readonly tone: StatusPillTone;
  readonly textClass: string;
  readonly borderClass: string;
  readonly dotClass: string;
  readonly explanation: string;
}

const ZONE_META: Readonly<Record<FearGreedZone, ZoneMeta>> = {
  EXTREME_FEAR: {
    label: 'Miedo extremo',
    tone: 'danger',
    textClass: 'text-rose-400',
    borderClass: 'border-rose-700/50 hover:border-rose-500/60',
    dotClass: 'bg-rose-400',
    explanation:
      'El mercado está en pánico o capitulación generalizada. Históricamente suele coincidir con zonas de sobreventa o acumulación gradual, aunque el riesgo de volatilidad sigue alto.',
  },
  FEAR: {
    label: 'Miedo',
    tone: 'warning',
    textClass: 'text-orange-300',
    borderClass: 'border-orange-700/45 hover:border-orange-500/55',
    dotClass: 'bg-orange-400',
    explanation:
      'Predomina la cautela y el pesimismo entre los participantes. El apetito por riesgo es moderado-bajo y muchos inversores prefieren esperar confirmación.',
  },
  NEUTRAL: {
    label: 'Neutral',
    tone: 'neutral',
    textClass: 'text-slate-200',
    borderClass: 'border-slate-800/90 hover:border-slate-700',
    dotClass: 'bg-amber-300',
    explanation:
      'El sentimiento del mercado está equilibrado, sin señales claras de pánico ni de euforia extrema.',
  },
  GREED: {
    label: 'Codicia',
    tone: 'success',
    textClass: 'text-lime-300',
    borderClass: 'border-lime-700/45 hover:border-lime-500/55',
    dotClass: 'bg-lime-400',
    explanation:
      'Aumenta el optimismo y el apetito por riesgo. Conviene vigilar el apalancamiento (funding) y evitar perseguir subas sin plan de salida.',
  },
  EXTREME_GREED: {
    label: 'Codicia extrema',
    tone: 'success',
    textClass: 'text-emerald-300',
    borderClass: 'border-emerald-700/50 hover:border-emerald-500/60',
    dotClass: 'bg-emerald-400',
    explanation:
      'Euforia generalizada en el mercado cripto. Históricamente eleva la probabilidad de tomas de ganancia y correcciones bruscas.',
  },
};

function formatDeltaLabel(delta: number | null): string | null {
  if (delta === null) return null;
  if (delta === 0) return 'sin cambios';
  return `${delta > 0 ? '+' : ''}${String(delta)} pts`;
}

function zoneToStatTone(zone: FearGreedZone): DetailStatTone {
  if (zone === 'EXTREME_FEAR') return 'negative';
  if (zone === 'FEAR') return 'warning';
  if (zone === 'GREED' || zone === 'EXTREME_GREED') return 'positive';
  return 'default';
}

function buildHistoryStat(
  label: string,
  point: FearGreedPoint | null,
  currentValue: number,
): DetailStat {
  if (point === null) {
    return { label, value: 'Sin dato', tone: 'muted' };
  }
  const delta = computeFearGreedDelta(currentValue, point);
  const deltaText = formatDeltaLabel(delta);
  const hint = deltaText !== null ? `Hoy vs. ${label.toLowerCase()}: ${deltaText}` : undefined;
  return {
    label,
    value: `${String(point.value)}/100 · ${ZONE_META[point.zone].label}`,
    tone: zoneToStatTone(point.zone),
    ...(hint !== undefined ? { hint } : {}),
  };
}

export function FearGreedThermometer({ snapshot, isLoading = false }: FearGreedThermometerProps) {
  const [isDetailOpen, setIsDetailOpen] = useState(false);

  if (snapshot === null) {
    return (
      <div className="space-y-1.5 rounded-xl border border-slate-800/80 bg-slate-950/70 px-3 py-2.5 text-xs">
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 font-medium text-slate-300">
            <Gauge className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
            <span>Termómetro Miedo y Codicia</span>
          </span>
          <span className="font-mono text-[11px] text-slate-500">
            {isLoading ? 'Sincronizando...' : 'Sin datos'}
          </span>
        </div>
        <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-800/90" />
        <p className="text-[11px] text-slate-500">
          {isLoading
            ? 'Consultando sentimiento global del mercado cripto...'
            : 'No pudimos cargar el índice de Miedo y Codicia en este momento.'}
        </p>
      </div>
    );
  }

  const { current, previousDay, lastWeek, lastMonth, history } = snapshot;
  const meta = ZONE_META[current.zone];
  const dayDelta = computeFearGreedDelta(current.value, previousDay);
  const dayDeltaText = formatDeltaLabel(dayDelta);
  const sparklineValues = history
    .slice()
    .reverse()
    .map((point) => point.value);

  const historyStats: readonly DetailStat[] = [
    {
      label: 'Hoy',
      value: `${String(current.value)}/100 · ${meta.label}`,
      tone: zoneToStatTone(current.zone),
    },
    buildHistoryStat('Ayer', previousDay, current.value),
    buildHistoryStat('Hace 7 días', lastWeek, current.value),
    buildHistoryStat('Hace 30 días', lastMonth, current.value),
  ];

  return (
    <>
      <button
        type="button"
        aria-label="Ver detalle del Termómetro Miedo y Codicia"
        onClick={() => {
          setIsDetailOpen(true);
        }}
        className={`flex w-full flex-col gap-2 rounded-xl border bg-slate-950/75 px-3 py-2.5 text-left text-xs transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-500 ${meta.borderClass}`}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            <Gauge className={`h-4 w-4 shrink-0 ${meta.textClass}`} aria-hidden="true" />
            <div className="min-w-0">
              <span className="block font-medium text-slate-200">Termómetro Miedo y Codicia</span>
              <span className={`block text-[11px] font-medium ${meta.textClass}`}>
                {meta.label}
                {dayDeltaText !== null ? ` · vs. ayer ${dayDeltaText}` : ''}
              </span>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            <span className={`font-mono text-sm font-bold tabular-nums ${meta.textClass}`}>
              {current.value}
            </span>
            <span className="font-mono text-[10px] text-slate-500">/100</span>
            <ChevronRight className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
          </div>
        </div>

        <div className="space-y-1">
          <div className="relative h-2 w-full rounded-full bg-slate-800/90">
            <div className="flex h-full w-full overflow-hidden rounded-full">
              <div className="h-full w-[25%] bg-rose-500/65" />
              <div className="h-full w-[20%] bg-orange-400/60" />
              <div className="h-full w-[10%] bg-amber-300/55" />
              <div className="h-full w-[20%] bg-lime-400/60" />
              <div className="h-full w-[25%] bg-emerald-500/65" />
            </div>
            <div
              data-testid="fear-greed-marker"
              className={`absolute top-1/2 h-3.5 w-2 -translate-x-1/2 -translate-y-1/2 rounded-full ring-2 ring-slate-950 ${meta.dotClass}`}
              style={{ left: `${String(current.value)}%` }}
            />
          </div>
          <div className="flex items-center justify-between text-[10px] text-slate-500">
            <span>0 · Miedo</span>
            <span>50 · Neutral</span>
            <span>100 · Codicia</span>
          </div>
        </div>

        {snapshot.isCachedFallback ? (
          <span className="text-[10px] text-amber-300/90">
            Mostrando última lectura guardada en caché local
          </span>
        ) : null}
      </button>

      <ModalDialog
        isOpen={isDetailOpen}
        title="Termómetro Miedo y Codicia"
        description="Índice de sentimiento global del mercado cripto (0 a 100)"
        placement="sheet"
        onClose={() => {
          setIsDetailOpen(false);
        }}
      >
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-800/90 bg-slate-950/75 p-3">
            <div className="space-y-1">
              <div className="flex items-baseline gap-1 font-mono tabular-nums">
                <span className={`text-3xl font-bold tracking-tight ${meta.textClass}`}>
                  {current.value}
                </span>
                <span className="text-xs text-slate-500">/ 100</span>
              </div>
              <StatusPill tone={meta.tone}>{meta.label}</StatusPill>
            </div>
            {sparklineValues.length >= 2 ? (
              <div className="flex flex-col items-end gap-1">
                <MiniSparkline
                  values={sparklineValues}
                  trend={
                    (sparklineValues[sparklineValues.length - 1] ?? 0) > (sparklineValues[0] ?? 0)
                      ? 'up'
                      : (sparklineValues[sparklineValues.length - 1] ?? 0) <
                          (sparklineValues[0] ?? 0)
                        ? 'down'
                        : 'flat'
                  }
                  width={92}
                  height={32}
                />
                <span className="text-[10px] text-slate-500">Últimos {history.length} días</span>
              </div>
            ) : null}
          </div>

          <p className="rounded-xl border border-slate-800/90 bg-slate-950/60 p-3 text-xs leading-relaxed text-slate-300">
            {meta.explanation}
          </p>

          <DetailStatList title="Evolución reciente" stats={historyStats} />

          <p className="flex items-start gap-1.5 text-[11px] leading-relaxed text-slate-500">
            <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>
              Fuente: Alternative.me · Actualizado {formatClockTime(snapshot.capturedAtMs)}. El
              índice mide sentimiento agregado y no constituye una recomendación de inversión.
            </span>
          </p>
        </div>
      </ModalDialog>
    </>
  );
}
