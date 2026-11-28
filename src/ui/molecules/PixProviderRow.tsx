import { ExternalLink } from 'lucide-react';
import type { PixQuoteCurrency, RankedPixProvider } from '@/domain/math/pixArbitrage';
import { StatusPill } from '@/ui/atoms/StatusPill';

export interface PixProviderRowProps {
  readonly provider: RankedPixProvider;
  readonly currency: PixQuoteCurrency;
}

function formatPixRate(rate: number, currency: PixQuoteCurrency): string {
  const decimals = currency === 'ARS' ? 2 : 4;
  return `${rate.toFixed(decimals)} ${currency}/BRL`;
}

function isSafeHttpsUrl(url: string | null): url is string {
  return url !== null && url.startsWith('https://');
}

export function PixProviderRow({ provider, currency }: PixProviderRowProps) {
  const isCheapest = provider.rank === 1;
  const diffLabel =
    provider.diffFromCheapestPct === 0
      ? 'Mejor tasa'
      : `+${(provider.diffFromCheapestPct * 100).toFixed(2)}%`;

  return (
    <div
      data-provider={provider.slug}
      className="flex items-center justify-between gap-2 rounded-lg border border-slate-800 bg-slate-950/60 p-2.5 sm:p-3"
    >
      <div className="flex min-w-0 items-center gap-2">
        <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-slate-800 font-mono text-xs font-semibold text-slate-200 tabular-nums">
          #{provider.rank}
        </span>
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <span className="truncate text-sm font-medium text-slate-100">
              {provider.displayName}
            </span>
            {isSafeHttpsUrl(provider.url) ? (
              <a
                href={provider.url}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={`Abrir ${provider.displayName}`}
                className="inline-flex items-center text-sky-400 hover:text-sky-300"
              >
                <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              </a>
            ) : null}
          </div>
          <div className="font-mono text-xs text-slate-300 tabular-nums">
            {formatPixRate(provider.rate, currency)}
          </div>
        </div>
      </div>

      <StatusPill tone={isCheapest ? 'success' : 'neutral'}>{diffLabel}</StatusPill>
    </div>
  );
}
