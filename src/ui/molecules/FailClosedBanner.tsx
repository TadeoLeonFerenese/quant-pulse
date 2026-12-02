import { ShieldAlert } from 'lucide-react';

export interface FailClosedBannerProps {
  readonly degradedSourceIds: readonly string[];
  readonly warningReason: string | null;
}

function formatSourceLabel(sourceId: string): string {
  if (sourceId === 'macro:dolarapi') {
    return 'Dólares / Simulador';
  }
  if (sourceId === 'investments:market') {
    return 'Inversiones';
  }
  if (sourceId === 'pix:comparapix') {
    return 'PIX';
  }
  if (sourceId.startsWith('crypto:')) {
    const symbol = sourceId.slice('crypto:'.length);
    return `Cripto (${symbol})`;
  }
  return sourceId;
}

export function FailClosedBanner({ degradedSourceIds, warningReason }: FailClosedBannerProps) {
  if (degradedSourceIds.length === 0) {
    return null;
  }

  const domainLabels = degradedSourceIds.map(formatSourceLabel).join(', ');

  return (
    <div
      role="alert"
      className="flex items-start gap-2 rounded-lg border border-rose-800/70 bg-rose-950/60 p-2.5 text-xs text-rose-200 sm:p-3"
    >
      <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" aria-hidden="true" />
      <div className="min-w-0 space-y-0.5">
        <p className="font-medium text-rose-100">
          Recomendaciones bloqueadas por integridad en: {domainLabels}
        </p>
        {warningReason !== null ? <p className="text-rose-300/90">{warningReason}</p> : null}
      </div>
    </div>
  );
}
