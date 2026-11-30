import { ExternalLink } from 'lucide-react';
import type { PixQuoteCurrency, RankedPixProvider } from '@/domain/math/pixArbitrage';
import { StatusPill } from '@/ui/atoms/StatusPill';

export interface PixProviderRowProps {
  readonly provider: RankedPixProvider;
  readonly currency: PixQuoteCurrency;
}

function formatPixRateParts(
  rate: number,
  currency: PixQuoteCurrency,
): { readonly integer: string; readonly decimals: string } {
  const decimals = currency === 'ARS' ? 2 : 4;
  const formatted = rate.toFixed(decimals);
  const dotIndex = formatted.lastIndexOf('.');
  if (dotIndex === -1) {
    return { integer: formatted, decimals: '' };
  }
  return {
    integer: formatted.slice(0, dotIndex),
    decimals: formatted.slice(dotIndex),
  };
}

function isSafeHttpsUrl(url: string | null): url is string {
  return url !== null && url.startsWith('https://');
}

export function PixProviderRow({ provider, currency }: PixProviderRowProps) {
  const isCheapest = provider.rank === 1;
  const isTopThree = provider.rank <= 3;
  const diffLabel =
    provider.diffFromCheapestPct === 0
      ? 'Mejor tasa'
      : `+${(provider.diffFromCheapestPct * 100).toFixed(2)}%`;
  const diffTone = isCheapest
    ? 'success'
    : provider.diffFromCheapestPct >= 0.03
      ? 'warning'
      : 'neutral';

  const rateParts = formatPixRateParts(provider.rate, currency);

  return (
    <article
      data-provider={provider.slug}
      className={`flex items-center justify-between gap-2.5 rounded-xl border bg-slate-950/85 px-3 py-2.5 transition-colors ${
        isCheapest
          ? 'border-emerald-700/50 hover:border-emerald-500/50'
          : 'border-slate-800/90 hover:border-slate-700'
      }`}
    >
      <div className="flex min-w-0 items-center gap-2.5">
        <span
          className={`inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border font-mono text-xs font-bold tabular-nums ${
            isCheapest
              ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
              : isTopThree
                ? 'border-slate-700 bg-slate-800/90 text-slate-200'
                : 'border-slate-800 bg-slate-900/90 text-slate-400'
          }`}
        >
          #{provider.rank}
        </span>
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <span className="truncate text-sm font-semibold text-slate-100">
              {provider.displayName}
            </span>
            {isSafeHttpsUrl(provider.url) ? (
              <a
                href={provider.url}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={`Abrir ${provider.displayName}`}
                className="inline-flex shrink-0 items-center text-sky-400 hover:text-sky-300"
              >
                <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              </a>
            ) : null}
          </div>
          <div className="mt-0.5 flex items-baseline gap-1 font-mono tabular-nums">
            <span className="inline-flex items-baseline">
              <span
                className={`text-sm font-bold ${isCheapest ? 'text-emerald-400' : 'text-slate-100'}`}
              >
                {rateParts.integer}
              </span>
              {rateParts.decimals !== '' ? (
                <span
                  className={`text-[11px] font-medium ${
                    isCheapest ? 'text-emerald-400/75' : 'text-slate-400'
                  }`}
                >
                  {rateParts.decimals}
                </span>
              ) : null}
            </span>
            <span className="text-[10px] font-medium text-slate-500">{currency}/BRL</span>
          </div>
        </div>
      </div>

      <StatusPill tone={diffTone}>{diffLabel}</StatusPill>
    </article>
  );
}
