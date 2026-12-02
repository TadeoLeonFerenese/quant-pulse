import { Activity, RefreshCw } from 'lucide-react';
import type { IntegrityStatus } from '@/domain/integrity/types';
import { Button } from '@/ui/atoms/Button';
import { formatTimestampToSecond } from '@/ui/atoms/IntegrityBadge';

export interface DashboardHeaderProps {
  readonly status: IntegrityStatus;
  readonly capturedAtMs: number | null;
  readonly isPartial?: boolean;
  readonly isSyncing?: boolean;
  readonly isRefreshing: boolean;
  readonly onRefresh: () => void;
}

const STATUS_DOT_STYLES: Readonly<
  Record<IntegrityStatus, { readonly label: string; readonly dot: string; readonly text: string }>
> = {
  FRESH: { label: 'En vivo', dot: 'bg-emerald-500', text: 'text-emerald-400' },
  STALE: { label: 'Desactualizado', dot: 'bg-yellow-500', text: 'text-yellow-400' },
  OFFLINE_FALLBACK: { label: 'Caché', dot: 'bg-yellow-500', text: 'text-yellow-400' },
  ANOMALY_BLOCKED: { label: 'Anomalía bloqueada', dot: 'bg-rose-500', text: 'text-rose-400' },
  OFFLINE_EMPTY: { label: 'Sin conexión', dot: 'bg-rose-500', text: 'text-rose-400' },
};

export function DashboardHeader({
  status,
  capturedAtMs,
  isPartial = false,
  isSyncing = false,
  isRefreshing,
  onRefresh,
}: DashboardHeaderProps) {
  const showSyncing = isSyncing && status === 'OFFLINE_EMPTY' && !isPartial;
  const showPartial = !showSyncing && status === 'OFFLINE_EMPTY' && isPartial;
  const base = STATUS_DOT_STYLES[status];

  const statusLabel = showSyncing ? 'Sincronizando' : showPartial ? 'Parcial' : base.label;
  const dotClass = showSyncing
    ? 'bg-slate-400 animate-pulse'
    : showPartial
      ? 'bg-yellow-500'
      : base.dot;
  const subtextClass = showSyncing ? 'text-slate-400' : showPartial ? 'text-yellow-400' : base.text;
  const timeText = capturedAtMs !== null ? formatTimestampToSecond(capturedAtMs) : '--:--:--';
  const showSubtext = showSyncing || status !== 'FRESH';

  return (
    <header className="flex items-center justify-between gap-3">
      <div className="flex min-w-0 items-center gap-2.5">
        <div className="relative inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-slate-800 bg-gradient-to-br from-slate-950 via-slate-900 to-teal-950/70">
          <Activity className="h-4 w-4 text-emerald-400" aria-hidden="true" />
          <span
            role="status"
            data-status={status}
            title={`${statusLabel} · ${timeText}`}
            className={`absolute -right-0.5 -bottom-0.5 h-2 w-2 rounded-full ring-2 ring-slate-950 ${dotClass}`}
          >
            <span className="sr-only">
              {statusLabel} {timeText}
            </span>
          </span>
        </div>

        <div className="min-w-0">
          <h1 className="truncate text-base leading-tight font-semibold tracking-tight text-slate-100 sm:text-lg">
            Quant-Pulse
          </h1>
          {showSubtext ? (
            <span className={`block text-[10px] leading-tight font-medium ${subtextClass}`}>
              {statusLabel}
            </span>
          ) : null}
        </div>
      </div>

      <Button
        variant="secondary"
        size="icon"
        aria-label="Actualizar datos"
        onClick={onRefresh}
        disabled={isRefreshing}
      >
        <RefreshCw
          className={`h-4 w-4 ${isRefreshing ? 'animate-spin' : ''}`.trim()}
          aria-hidden="true"
        />
      </Button>
    </header>
  );
}
