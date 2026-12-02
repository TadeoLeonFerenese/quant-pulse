import { ArrowLeftRight, Award, ChevronDown, ChevronUp, ShieldAlert } from 'lucide-react';
import { useState } from 'react';
import type { IntegrityStatus } from '@/domain/integrity/types';
import type { PixQuoteCurrency } from '@/domain/math/pixArbitrage';
import type { PixSignalEvaluation } from '@/domain/pix/types';
import { Button } from '@/ui/atoms/Button';
import { StatusPill } from '@/ui/atoms/StatusPill';
import {
  DESKTOP_LIST_LIMIT,
  DESKTOP_MEDIA_QUERY,
  MOBILE_LIST_LIMIT,
  useMediaQuery,
} from '@/ui/hooks/useMediaQuery';
import { PixProviderRow } from '@/ui/molecules/PixProviderRow';
import { SourceAttributionFooter } from '@/ui/molecules/SourceAttributionFooter';

export interface PixBestRateCardProps {
  readonly evaluation: PixSignalEvaluation;
  readonly isLoading?: boolean;
  readonly sourceStatus?: IntegrityStatus;
  readonly sourceCapturedAtMs?: number | null;
  readonly onChangeCurrency: (currency: PixQuoteCurrency) => void;
}

const CURRENCIES: readonly PixQuoteCurrency[] = ['ARS', 'USD', 'USDT'];

function formatCheapestParts(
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

export function PixBestRateCard({
  evaluation,
  isLoading = false,
  sourceStatus,
  sourceCapturedAtMs = null,
  onChangeCurrency,
}: PixBestRateCardProps) {
  const isDesktop = useMediaQuery(DESKTOP_MEDIA_QUERY);
  const [isExpanded, setIsExpanded] = useState(false);

  const initialLimit = isDesktop ? DESKTOP_LIST_LIMIT : MOBILE_LIST_LIMIT;

  return (
    <section
      aria-label="Comparador PIX"
      className="h-fit space-y-3.5 rounded-2xl border border-slate-800 bg-slate-900/75 p-4 sm:p-5"
    >
      <div className="flex flex-wrap items-start justify-between gap-2.5">
        <div className="flex min-w-0 items-center gap-2.5">
          <span
            aria-hidden="true"
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-emerald-500/30 bg-emerald-500/12 text-emerald-400"
          >
            <ArrowLeftRight className="h-4 w-4" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <h2 className="text-sm font-semibold text-slate-100 sm:text-base">Comparador PIX</h2>
            <p className="text-xs text-slate-400">Ranking de billeteras en ARS, USD y USDT</p>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          {CURRENCIES.map((currency) => (
            <Button
              key={currency}
              variant={evaluation.currency === currency ? 'primary' : 'secondary'}
              size="sm"
              aria-pressed={evaluation.currency === currency}
              onClick={() => {
                onChangeCurrency(currency);
              }}
            >
              {currency}
            </Button>
          ))}
        </div>
      </div>

      {evaluation.signal === 'BLOCKED' ? (
        <div className="space-y-2 rounded-xl border border-rose-800/60 bg-rose-950/30 p-3.5">
          <StatusPill tone="danger" icon={ShieldAlert}>
            Bloqueado por integridad
          </StatusPill>
          <p className="text-xs text-rose-200">{evaluation.headline}</p>
        </div>
      ) : evaluation.signal === 'NO_DATA' || evaluation.ranking.status === 'NO_QUOTES' ? (
        <div className="space-y-2 rounded-xl border border-slate-800 bg-slate-950/70 p-3.5">
          <StatusPill tone="neutral">Sin cotizaciones</StatusPill>
          <p className="text-xs text-slate-400">{evaluation.headline}</p>
        </div>
      ) : (
        (() => {
          const { ranking } = evaluation;
          const totalCount = ranking.ranked.length;
          const hasOverflow = totalCount > initialLimit;
          const remainingCount = Math.max(0, totalCount - initialLimit);
          const visibleProviders = isExpanded
            ? ranking.ranked
            : ranking.ranked.slice(0, initialLimit);
          const savingsPct = (ranking.savingsVsAveragePct * 100).toFixed(2);
          const cheapestParts = formatCheapestParts(ranking.cheapest.rate, evaluation.currency);

          return (
            <div className="space-y-3">
              <div className="rounded-xl border border-emerald-700/50 bg-emerald-950/25 p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <StatusPill tone="success" icon={Award}>
                      Mejor tasa
                    </StatusPill>
                    <span className="rounded-md border border-slate-800 bg-slate-950/70 px-2 py-0.5 font-mono text-[11px] text-slate-300 tabular-nums">
                      {totalCount} {totalCount === 1 ? 'billetera' : 'billeteras'}
                    </span>
                  </div>
                  <span className="font-mono text-xs font-medium text-emerald-300 tabular-nums">
                    Ahorro {savingsPct}% vs promedio
                  </span>
                </div>

                <div className="mt-2.5 flex flex-wrap items-baseline justify-between gap-2 border-t border-emerald-800/40 pt-2.5">
                  <p className="text-base font-semibold text-slate-100">{evaluation.headline}</p>
                  <p className="inline-flex items-baseline gap-1 font-mono tabular-nums">
                    <span className="inline-flex items-baseline">
                      <span className="text-xl font-bold tracking-tight text-emerald-400">
                        {cheapestParts.integer}
                      </span>
                      {cheapestParts.decimals !== '' ? (
                        <span className="text-xs font-semibold text-emerald-400/75">
                          {cheapestParts.decimals}
                        </span>
                      ) : null}
                    </span>
                    <span className="text-xs font-medium text-emerald-300/80">
                      {evaluation.currency}/BRL
                    </span>
                  </p>
                </div>
              </div>

              <div className="space-y-2">
                {visibleProviders.map((provider) => (
                  <PixProviderRow
                    key={provider.slug}
                    provider={provider}
                    currency={evaluation.currency}
                  />
                ))}
              </div>

              {hasOverflow ? (
                <Button
                  variant="ghost"
                  size="sm"
                  fullWidth
                  aria-expanded={isExpanded}
                  onClick={() => {
                    setIsExpanded((prev) => !prev);
                  }}
                >
                  {isExpanded ? (
                    <>
                      <ChevronUp className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <span>Ver menos</span>
                    </>
                  ) : (
                    <>
                      <ChevronDown className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <span>Ver más ({remainingCount})</span>
                    </>
                  )}
                </Button>
              ) : null}
            </div>
          );
        })()
      )}

      <SourceAttributionFooter
        sources={[{ name: 'ComparaPix', url: 'https://comparapix.ar' }]}
        status={sourceStatus ?? (evaluation.canRecommend ? 'FRESH' : 'OFFLINE_EMPTY')}
        capturedAtMs={sourceCapturedAtMs}
        isSyncing={isLoading}
      />
    </section>
  );
}
