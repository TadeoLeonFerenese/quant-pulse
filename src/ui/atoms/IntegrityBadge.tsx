import { AlertTriangle, RefreshCw, ShieldAlert, ShieldCheck, WifiOff } from 'lucide-react';
import type { IntegrityStatus } from '@/domain/integrity/types';

export interface IntegrityBadgeProps {
  readonly status: IntegrityStatus;
  readonly capturedAtMs: number | null;
  readonly timeZone?: string;
  readonly isPartial?: boolean;
  readonly isSyncing?: boolean;
  readonly compact?: boolean;
}

const STATUS_META: Record<
  IntegrityStatus,
  {
    readonly label: string;
    readonly containerClasses: string;
    readonly dotClass: string;
    readonly Icon: typeof ShieldCheck;
  }
> = {
  FRESH: {
    label: 'En vivo',
    containerClasses: 'border-emerald-700/60 bg-emerald-950/60 text-emerald-300',
    dotClass: 'bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.65)]',
    Icon: ShieldCheck,
  },
  STALE: {
    label: 'Desactualizado',
    containerClasses: 'border-yellow-600/60 bg-yellow-950/60 text-yellow-300',
    dotClass: 'bg-yellow-400',
    Icon: AlertTriangle,
  },
  OFFLINE_FALLBACK: {
    label: 'Sin conexión (caché)',
    containerClasses: 'border-yellow-600/60 bg-yellow-950/60 text-yellow-300',
    dotClass: 'bg-yellow-400',
    Icon: WifiOff,
  },
  ANOMALY_BLOCKED: {
    label: 'Anomalía bloqueada',
    containerClasses: 'border-rose-700/60 bg-rose-950/60 text-rose-300',
    dotClass: 'bg-rose-400',
    Icon: ShieldAlert,
  },
  OFFLINE_EMPTY: {
    label: 'Sin conexión',
    containerClasses: 'border-rose-700/60 bg-rose-950/60 text-rose-300',
    dotClass: 'bg-rose-400',
    Icon: WifiOff,
  },
};

export function formatTimestampToSecond(timestampMs: number, timeZone?: string): string {
  const options: Intl.DateTimeFormatOptions = {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
    ...(timeZone !== undefined ? { timeZone } : {}),
  };
  return new Intl.DateTimeFormat('es-AR', options).format(new Date(timestampMs));
}

export function IntegrityBadge({
  status,
  capturedAtMs,
  timeZone,
  isPartial = false,
  isSyncing = false,
  compact = false,
}: IntegrityBadgeProps) {
  const baseMeta = STATUS_META[status];
  const showSyncing = isSyncing && status === 'OFFLINE_EMPTY' && !isPartial;
  const showPartial = !showSyncing && status === 'OFFLINE_EMPTY' && isPartial;
  const label = showSyncing ? 'Sincronizando' : showPartial ? 'Parcial' : baseMeta.label;
  const containerClasses = showSyncing
    ? 'border-slate-700 bg-slate-800/80 text-slate-300'
    : showPartial
      ? 'border-yellow-600/60 bg-yellow-950/60 text-yellow-300'
      : baseMeta.containerClasses;
  const dotClass = showPartial ? 'bg-yellow-400' : baseMeta.dotClass;
  const Icon = showSyncing ? RefreshCw : showPartial ? AlertTriangle : baseMeta.Icon;
  const timeText =
    capturedAtMs !== null ? formatTimestampToSecond(capturedAtMs, timeZone) : '--:--:--';

  if (compact) {
    if (!showSyncing && status === 'FRESH') {
      return (
        <span
          role="status"
          data-status={status}
          title={`${label} · ${timeText}`}
          className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-emerald-700/45 bg-emerald-950/50"
        >
          <span className={`h-2.5 w-2.5 rounded-full ${dotClass}`} aria-hidden="true" />
          <span className="sr-only">
            {label} {timeText}
          </span>
        </span>
      );
    }

    return (
      <span
        role="status"
        data-status={status}
        title={`${label} · ${timeText}`}
        className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium ${containerClasses}`}
      >
        {showSyncing ? (
          <RefreshCw className="h-3 w-3 shrink-0 animate-spin" aria-hidden="true" />
        ) : (
          <span className={`h-2 w-2 shrink-0 rounded-full ${dotClass}`} aria-hidden="true" />
        )}
        <span>{label}</span>
        <span className="sr-only">{timeText}</span>
      </span>
    );
  }

  return (
    <span
      role="status"
      data-status={status}
      className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-1 text-xs font-medium ${containerClasses}`}
    >
      <Icon
        className={`h-3.5 w-3.5 shrink-0 ${showSyncing ? 'animate-spin' : ''}`.trim()}
        aria-hidden="true"
      />
      <span>{label}</span>
      <span className="font-mono tabular-nums opacity-90">{timeText}</span>
    </span>
  );
}
