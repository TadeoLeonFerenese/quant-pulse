import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';

export type StatusPillTone = 'success' | 'danger' | 'warning' | 'neutral' | 'info';

export interface StatusPillProps {
  readonly tone: StatusPillTone;
  readonly icon?: LucideIcon;
  readonly children: ReactNode;
}

const TONE_CLASSES: Readonly<Record<StatusPillTone, string>> = {
  success: 'border-emerald-700/60 bg-emerald-950/70 text-emerald-300',
  danger: 'border-rose-700/60 bg-rose-950/70 text-rose-300',
  warning: 'border-yellow-600/60 bg-yellow-950/70 text-yellow-300',
  neutral: 'border-slate-700 bg-slate-800/80 text-slate-300',
  info: 'border-sky-700/60 bg-sky-950/70 text-sky-300',
};

export function StatusPill({ tone, icon: Icon, children }: StatusPillProps) {
  return (
    <span
      data-tone={tone}
      className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-xs font-medium whitespace-nowrap select-none ${TONE_CLASSES[tone]}`}
    >
      {Icon !== undefined ? <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" /> : null}
      <span>{children}</span>
    </span>
  );
}
