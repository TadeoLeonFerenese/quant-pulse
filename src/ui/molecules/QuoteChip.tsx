export interface QuoteChipProps {
  readonly label: string;
  readonly bid: number;
  readonly ask: number;
}

function formatArs(value: number): string {
  return new Intl.NumberFormat('es-AR', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(value);
}

export function QuoteChip({ label, bid, ask }: QuoteChipProps) {
  return (
    <div className="rounded-lg border border-slate-800 bg-slate-950/70 p-2.5">
      <div className="text-[11px] font-medium tracking-wide text-slate-400">{label}</div>
      <div className="mt-0.5 font-mono text-sm font-semibold text-slate-100 tabular-nums">
        ${formatArs(ask)}
      </div>
      <div className="font-mono text-[11px] text-slate-500 tabular-nums">
        Comp. ${formatArs(bid)}
      </div>
    </div>
  );
}
