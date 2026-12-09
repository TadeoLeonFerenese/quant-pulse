import { ArrowDownRight, ArrowUpRight, Minus } from 'lucide-react';

export type ChangeDirection = 'up' | 'down' | 'flat';
export type ChangePillSize = 'sm' | 'md';

export interface ChangePillProps {
  /** Variation already expressed in percentage points (e.g. -2.4 means -2.40%). */
  readonly pct: number | null;
  readonly size?: ChangePillSize;
}

const FLAT_THRESHOLD_PCT = 0.01;

const DIRECTION_CLASSES: Readonly<Record<ChangeDirection, string>> = {
  up: 'border-emerald-700/45 bg-emerald-950/50 text-emerald-300',
  down: 'border-rose-700/45 bg-rose-950/50 text-rose-300',
  flat: 'border-slate-800 bg-slate-900/80 text-slate-400',
};

const SIZE_CLASSES: Readonly<
  Record<ChangePillSize, { readonly box: string; readonly icon: string }>
> = {
  sm: { box: 'px-1.5 py-0.5 text-[11px]', icon: 'h-3 w-3' },
  md: { box: 'px-2 py-1 text-xs', icon: 'h-3.5 w-3.5' },
};

export function resolveChangeDirection(pct: number): ChangeDirection {
  if (pct > FLAT_THRESHOLD_PCT) return 'up';
  if (pct < -FLAT_THRESHOLD_PCT) return 'down';
  return 'flat';
}

export function formatSignedPct(pct: number, digits = 2): string {
  return `${pct >= 0 ? '+' : ''}${pct.toFixed(digits)}%`;
}

export function ChangePill({ pct, size = 'sm' }: ChangePillProps) {
  if (pct === null || !Number.isFinite(pct)) {
    return null;
  }

  const direction = resolveChangeDirection(pct);
  const Icon = direction === 'up' ? ArrowUpRight : direction === 'down' ? ArrowDownRight : Minus;
  const sizeClasses = SIZE_CLASSES[size];

  return (
    <span
      data-direction={direction}
      className={`inline-flex items-center gap-0.5 rounded-md border font-mono font-semibold whitespace-nowrap tabular-nums select-none ${DIRECTION_CLASSES[direction]} ${sizeClasses.box}`}
    >
      <Icon className={`shrink-0 ${sizeClasses.icon}`} aria-hidden="true" />
      <span>{formatSignedPct(pct)}</span>
    </span>
  );
}
