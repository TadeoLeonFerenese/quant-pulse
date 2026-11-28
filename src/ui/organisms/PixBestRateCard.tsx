import { Award, ChevronDown, ChevronUp, ShieldAlert } from 'lucide-react';
import { useState } from 'react';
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

export interface PixBestRateCardProps {
  readonly evaluation: PixSignalEvaluation;
  readonly onChangeCurrency: (currency: PixQuoteCurrency) => void;
}

function formatCheapestRate(rate: number, currency: PixQuoteCurrency): string {
  const decimals = currency === 'ARS' ? 2 : 4;
  return `${rate.toFixed(decimals)} ${currency}/BRL`;
}

export function PixBestRateCard({ evaluation, onChangeCurrency }: PixBestRateCardProps) {
  const isDesktop = useMediaQuery(DESKTOP_MEDIA_QUERY);
  const [isExpanded, setIsExpanded] = useState(false);

  const initialLimit = isDesktop ? DESKTOP_LIST_LIMIT : MOBILE_LIST_LIMIT;

  return (
    <section
      aria-label="Comparador PIX"
      className="h-fit space-y-3 rounded-xl border border-slate-800 bg-slate-900/70 p-3.5 sm:p-5"
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h2 className="text-sm font-semibold text-slate-100 sm:text-base">Comparador PIX</h2>
          <p className="text-xs text-slate-400">Ranking de billeteras en ARS y USDT</p>
        </div>

        <div className="flex items-center gap-1.5">
          <Button
            variant={evaluation.currency === 'ARS' ? 'primary' : 'secondary'}
            size="sm"
            aria-pressed={evaluation.currency === 'ARS'}
            onClick={() => {
              onChangeCurrency('ARS');
            }}
          >
            ARS
          </Button>
          <Button
            variant={evaluation.currency === 'USDT' ? 'primary' : 'secondary'}
            size="sm"
            aria-pressed={evaluation.currency === 'USDT'}
            onClick={() => {
              onChangeCurrency('USDT');
            }}
          >
            USDT
          </Button>
        </div>
      </div>

      {evaluation.signal === 'BLOCKED' ? (
        <div className="space-y-2 rounded-lg border border-rose-800/60 bg-rose-950/30 p-3">
          <StatusPill tone="danger" icon={ShieldAlert}>
            Bloqueado por integridad
          </StatusPill>
          <p className="text-xs text-rose-200">{evaluation.headline}</p>
        </div>
      ) : evaluation.signal === 'NO_DATA' || evaluation.ranking.status === 'NO_QUOTES' ? (
        <div className="space-y-2 rounded-lg border border-slate-800 bg-slate-950/60 p-3">
          <StatusPill tone="neutral">Sin cotizaciones</StatusPill>
          <p className="text-xs text-slate-400">{evaluation.headline}</p>
        </div>
      ) : (
        (() => {
          const { ranking } = evaluation;
          const hasOverflow = ranking.ranked.length > initialLimit;
          const visibleProviders = isExpanded
            ? ranking.ranked
            : ranking.ranked.slice(0, initialLimit);
          const savingsPct = (ranking.savingsVsAveragePct * 100).toFixed(2);

          return (
            <div className="space-y-3">
              <div className="rounded-lg border border-emerald-700/60 bg-emerald-950/30 p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <StatusPill tone="success" icon={Award}>
                    Mejor tasa
                  </StatusPill>
                  <span className="font-mono text-xs text-emerald-300 tabular-nums">
                    Ahorro {savingsPct}% vs promedio
                  </span>
                </div>
                <p className="mt-2 text-base font-semibold text-slate-100">{evaluation.headline}</p>
                <p className="font-mono text-sm text-emerald-300 tabular-nums">
                  {formatCheapestRate(ranking.cheapest.rate, evaluation.currency)}
                </p>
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
                      <span>Ver más</span>
                    </>
                  )}
                </Button>
              ) : null}
            </div>
          );
        })()
      )}
    </section>
  );
}
