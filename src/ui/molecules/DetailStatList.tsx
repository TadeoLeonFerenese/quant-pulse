import type { ReactNode } from 'react';

export type DetailStatTone = 'default' | 'positive' | 'negative' | 'warning' | 'muted';

export interface DetailStat {
  readonly label: string;
  readonly value: ReactNode;
  readonly hint?: string;
  readonly tone?: DetailStatTone;
}

export interface DetailStatListProps {
  readonly title: string;
  readonly stats: readonly DetailStat[];
  /** Optional message shown instead of the stats (e.g. insufficient history). */
  readonly emptyMessage?: string;
}

const TONE_CLASSES: Readonly<Record<DetailStatTone, string>> = {
  default: 'text-slate-100',
  positive: 'text-emerald-400',
  negative: 'text-rose-400',
  warning: 'text-amber-300',
  muted: 'text-slate-400',
};

/** Read-only key/value block used inside detail sheets (TradingView "Key stats" style). */
export function DetailStatList({ title, stats, emptyMessage }: DetailStatListProps) {
  return (
    <section aria-label={title} className="space-y-2">
      <h3 className="text-[11px] font-semibold tracking-wider text-slate-500 uppercase">{title}</h3>
      {emptyMessage !== undefined ? (
        <p className="rounded-xl border border-slate-800 bg-slate-950/60 p-3 text-xs text-slate-400">
          {emptyMessage}
        </p>
      ) : (
        <dl className="divide-y divide-slate-800/80 rounded-xl border border-slate-800/90 bg-slate-950/60">
          {stats.map((stat) => (
            <div key={stat.label} className="flex items-center justify-between gap-3 px-3 py-2">
              <dt className="min-w-0">
                <span className="block text-xs text-slate-300">{stat.label}</span>
                {stat.hint !== undefined ? (
                  <span className="block text-[11px] text-slate-500">{stat.hint}</span>
                ) : null}
              </dt>
              <dd
                className={`shrink-0 text-right font-mono text-sm font-semibold tabular-nums ${
                  TONE_CLASSES[stat.tone ?? 'default']
                }`}
              >
                {stat.value}
              </dd>
            </div>
          ))}
        </dl>
      )}
    </section>
  );
}
