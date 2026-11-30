import { Banknote, Coins, Globe, Landmark, type LucideIcon } from 'lucide-react';
import type { DollarKind } from '@/domain/macro/types';

export interface QuoteChipProps {
  readonly kind: DollarKind;
  readonly label: string;
  readonly bid: number;
  readonly ask: number;
  readonly badgeText?: string;
}

interface DollarVisualMeta {
  readonly defaultTag: string;
  readonly Icon: LucideIcon;
  readonly iconBg: string;
  readonly iconText: string;
  readonly borderHover: string;
}

const DOLLAR_META: Readonly<Record<DollarKind, DollarVisualMeta>> = {
  MEP: {
    defaultTag: 'Bolsa',
    Icon: Landmark,
    iconBg: 'border-sky-500/30 bg-sky-500/12',
    iconText: 'text-sky-400',
    borderHover: 'hover:border-sky-500/35',
  },
  CCL: {
    defaultTag: 'Exterior',
    Icon: Globe,
    iconBg: 'border-indigo-500/30 bg-indigo-500/12',
    iconText: 'text-indigo-400',
    borderHover: 'hover:border-indigo-500/35',
  },
  BLUE: {
    defaultTag: 'Informal',
    Icon: Banknote,
    iconBg: 'border-emerald-500/30 bg-emerald-500/12',
    iconText: 'text-emerald-400',
    borderHover: 'hover:border-emerald-500/35',
  },
  CRIPTO: {
    defaultTag: 'USDT',
    Icon: Coins,
    iconBg: 'border-amber-500/30 bg-amber-500/12',
    iconText: 'text-amber-400',
    borderHover: 'hover:border-amber-500/35',
  },
};

function formatArsParts(value: number): { readonly integer: string; readonly decimals: string } {
  const formatted = new Intl.NumberFormat('es-AR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value);
  const commaIndex = formatted.lastIndexOf(',');
  if (commaIndex === -1) {
    return { integer: formatted, decimals: '' };
  }
  return {
    integer: formatted.slice(0, commaIndex),
    decimals: formatted.slice(commaIndex),
  };
}

function formatArsFull(value: number): string {
  return new Intl.NumberFormat('es-AR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value);
}

export function QuoteChip({ kind, label, bid, ask, badgeText }: QuoteChipProps) {
  const meta = DOLLAR_META[kind];
  const Icon = meta.Icon;
  const tag = badgeText ?? meta.defaultTag;
  const askParts = formatArsParts(ask);

  return (
    <article
      data-dollar-kind={kind}
      className={`overflow-hidden rounded-xl border border-slate-800/90 bg-slate-950/85 transition-colors ${meta.borderHover}`}
    >
      <div className="flex items-center justify-between gap-1.5 border-b border-slate-800/80 px-2.5 py-2">
        <div className="flex min-w-0 items-center gap-1.5">
          <span
            aria-hidden="true"
            className={`inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-lg border ${meta.iconBg} ${meta.iconText}`}
          >
            <Icon className="h-3.5 w-3.5" aria-hidden="true" />
          </span>
          <span className="truncate text-xs font-semibold tracking-wider text-slate-100">
            {label}
          </span>
        </div>
        <span className="shrink-0 rounded-md border border-slate-800 bg-slate-900/90 px-1.5 py-0.5 text-[10px] font-medium text-slate-400">
          {tag}
        </span>
      </div>

      <div className="px-2.5 py-2.5">
        <div className="text-[10px] font-medium tracking-wider text-slate-400 uppercase">Venta</div>
        <div className="mt-0.5 flex items-baseline gap-0.5 font-mono tabular-nums">
          <span className="text-xs font-medium text-slate-500">$</span>
          <span className="text-lg font-bold tracking-tight text-emerald-400 sm:text-xl">
            {askParts.integer}
          </span>
          {askParts.decimals !== '' ? (
            <span className="text-[11px] font-semibold text-emerald-400/75">
              {askParts.decimals}
            </span>
          ) : null}
        </div>
      </div>

      <div className="flex items-center justify-between gap-2 border-t border-slate-800/70 bg-slate-900/50 px-2.5 py-1.5">
        <span className="text-[10px] font-medium tracking-wider text-slate-500 uppercase">
          Compra
        </span>
        <span className="font-mono text-xs font-medium text-slate-200 tabular-nums">
          ${formatArsFull(bid)}
        </span>
      </div>
    </article>
  );
}
