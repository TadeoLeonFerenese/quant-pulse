import { Clock, Database } from 'lucide-react';
import type { IntegrityStatus } from '@/domain/integrity/types';
import { formatTimestampToSecond } from '@/ui/atoms/IntegrityBadge';

export interface DataSourceLink {
  readonly name: string;
  readonly url?: string;
}

export interface SourceAttributionFooterProps {
  readonly sources: readonly DataSourceLink[];
  readonly status?: IntegrityStatus;
  readonly capturedAtMs?: number | null;
  readonly timeZone?: string;
  readonly isSyncing?: boolean;
  readonly note?: string;
}

function isSafeHttpsUrl(url: string | undefined): url is string {
  return typeof url === 'string' && url.startsWith('https://');
}

const STATUS_DOT_META: Readonly<
  Record<
    IntegrityStatus,
    { readonly label: string; readonly dotClass: string; readonly textClass: string }
  >
> = {
  FRESH: { label: 'En vivo', dotClass: 'bg-emerald-400', textClass: 'text-emerald-300' },
  STALE: { label: 'Desactualizado', dotClass: 'bg-yellow-400', textClass: 'text-yellow-300' },
  OFFLINE_FALLBACK: { label: 'Caché', dotClass: 'bg-yellow-400', textClass: 'text-yellow-300' },
  ANOMALY_BLOCKED: { label: 'Anomalía', dotClass: 'bg-rose-400', textClass: 'text-rose-300' },
  OFFLINE_EMPTY: { label: 'Sin datos', dotClass: 'bg-rose-400', textClass: 'text-rose-300' },
};

export function SourceAttributionFooter({
  sources,
  status = 'OFFLINE_EMPTY',
  capturedAtMs = null,
  timeZone,
  isSyncing = false,
  note,
}: SourceAttributionFooterProps) {
  const showSyncing = isSyncing && status === 'OFFLINE_EMPTY';
  const meta = STATUS_DOT_META[status];
  const statusLabel = showSyncing ? 'Sincronizando' : meta.label;
  const dotClass = showSyncing ? 'bg-slate-400 animate-pulse' : meta.dotClass;
  const textClass = showSyncing ? 'text-slate-400' : meta.textClass;
  const timeText = capturedAtMs !== null ? formatTimestampToSecond(capturedAtMs, timeZone) : null;
  const prefix = sources.length > 1 ? 'Fuentes:' : 'Fuente:';

  return (
    <footer className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5 border-t border-slate-800/80 pt-2.5 text-[11px] text-slate-400">
      <div className="flex min-w-0 flex-wrap items-center gap-1.5">
        <Database className="h-3 w-3 shrink-0 text-slate-500" aria-hidden="true" />
        <span className="text-slate-500">{prefix}</span>
        {sources.map((source, index) => (
          <span key={source.name} className="inline-flex items-center gap-1.5">
            {index > 0 ? <span className="text-slate-600">·</span> : null}
            {isSafeHttpsUrl(source.url) ? (
              <a
                href={source.url}
                target="_blank"
                rel="noopener noreferrer"
                className="font-medium text-slate-300 underline decoration-slate-700 underline-offset-2 transition-colors hover:text-sky-300 hover:decoration-sky-400/60"
              >
                {source.name}
              </a>
            ) : (
              <span className="font-medium text-slate-300">{source.name}</span>
            )}
          </span>
        ))}
        {note !== undefined ? (
          <>
            <span className="text-slate-600">·</span>
            <span className="text-slate-500">{note}</span>
          </>
        ) : null}
      </div>

      <div className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-slate-800/90 bg-slate-950/75 px-2 py-0.5">
        <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${dotClass}`} aria-hidden="true" />
        <span className={`font-medium ${textClass}`}>{statusLabel}</span>
        {timeText !== null ? (
          <>
            <Clock className="h-2.5 w-2.5 shrink-0 text-slate-500" aria-hidden="true" />
            <span className="font-mono text-slate-300 tabular-nums">{timeText}</span>
          </>
        ) : null}
      </div>
    </footer>
  );
}
