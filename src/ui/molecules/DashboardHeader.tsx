import { Activity, Calculator, RefreshCw } from 'lucide-react';
import type { IntegrityStatus } from '@/domain/integrity/types';
import { Button } from '@/ui/atoms/Button';
import { IntegrityBadge } from '@/ui/atoms/IntegrityBadge';

export interface DashboardHeaderProps {
  readonly status: IntegrityStatus;
  readonly capturedAtMs: number | null;
  readonly isPartial?: boolean;
  readonly isSyncing?: boolean;
  readonly isRefreshing: boolean;
  readonly onRefresh: () => void;
  readonly onOpenSimulator?: () => void;
}

export function DashboardHeader({
  status,
  capturedAtMs,
  isPartial = false,
  isSyncing = false,
  isRefreshing,
  onRefresh,
  onOpenSimulator,
}: DashboardHeaderProps) {
  return (
    <header className="flex items-center justify-between gap-2">
      <div className="flex min-w-0 items-center gap-2">
        <Activity className="h-5 w-5 shrink-0 text-emerald-500" aria-hidden="true" />
        <h1 className="truncate text-base font-semibold tracking-tight text-slate-100 sm:text-lg">
          Quant-Pulse
        </h1>
      </div>
      <div className="flex shrink-0 items-center gap-2">
        <IntegrityBadge
          status={status}
          capturedAtMs={capturedAtMs}
          isPartial={isPartial}
          isSyncing={isSyncing}
          compact
        />
        {onOpenSimulator !== undefined ? (
          <Button
            variant="secondary"
            size="icon"
            aria-label="Abrir simulador"
            title="Simulador ¿Tasa o Dólar?"
            onClick={onOpenSimulator}
          >
            <Calculator className="h-4 w-4 text-sky-400" aria-hidden="true" />
          </Button>
        ) : null}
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
      </div>
    </header>
  );
}
