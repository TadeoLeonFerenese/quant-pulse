import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Minus,
  ShieldAlert,
  TrendingUp,
  type LucideIcon,
} from 'lucide-react';
import type { MarketAssetKind, MarketAssetSignalLevel } from '@/domain/math/investments';
import type { StatusPillTone } from '@/ui/atoms/StatusPill';

export interface InvestmentSignalMeta {
  readonly label: string;
  readonly tone: StatusPillTone;
  readonly Icon: LucideIcon;
  /** Text color for the compact inline indicator used inside list rows. */
  readonly textClass: string;
}

export const INVESTMENT_SIGNAL_META: Readonly<
  Record<MarketAssetSignalLevel, InvestmentSignalMeta>
> = {
  OPPORTUNITY: {
    label: 'Buen punto',
    tone: 'success',
    Icon: CheckCircle2,
    textClass: 'text-emerald-400',
  },
  TREND_UP: { label: 'Alcista', tone: 'info', Icon: TrendingUp, textClass: 'text-sky-400' },
  NEUTRAL: { label: 'En rango', tone: 'neutral', Icon: Minus, textClass: 'text-slate-400' },
  WAIT: { label: 'Esperar', tone: 'warning', Icon: Clock, textClass: 'text-amber-300' },
  CAUTION: { label: 'Cautela', tone: 'warning', Icon: AlertTriangle, textClass: 'text-amber-300' },
  BLOCKED: { label: 'Sin datos', tone: 'danger', Icon: ShieldAlert, textClass: 'text-rose-400' },
};

export interface InvestmentKindMeta {
  readonly label: string;
  readonly explanation: string;
  /** Monogram badge colors (border/bg/text). */
  readonly badgeClass: string;
}

export const INVESTMENT_KIND_META: Readonly<Record<MarketAssetKind, InvestmentKindMeta>> = {
  CEDEAR: {
    label: 'CEDEAR',
    explanation:
      'Certificado que replica una acción del exterior y cotiza en pesos en BYMA. Sigue al activo original y al dólar CCL.',
    badgeClass: 'border-sky-500/30 bg-sky-500/12 text-sky-300',
  },
  ACCION: {
    label: 'Acción AR',
    explanation:
      'Acción de una empresa argentina que cotiza en BYMA. Su precio depende del negocio local y del contexto macro.',
    badgeClass: 'border-violet-500/30 bg-violet-500/12 text-violet-300',
  },
  BONO: {
    label: 'Bono',
    explanation:
      'Título de deuda: prestás dinero a cambio de cupones e intereses. Su precio se mueve con el riesgo país y las tasas.',
    badgeClass: 'border-emerald-500/30 bg-emerald-500/12 text-emerald-300',
  },
  LECAP: {
    label: 'LECAP',
    explanation:
      'Letra del Tesoro en pesos que capitaliza intereses hasta el vencimiento. Alternativa de tasa fija al plazo fijo.',
    badgeClass: 'border-amber-500/30 bg-amber-500/12 text-amber-300',
  },
};

export type InvestmentQuoteCurrency = 'ARS' | 'USD';

/**
 * BYMA bonds ending in `D` (MEP) or `C` (CCL), such as AL30D / GD30D, are quoted in USD.
 * All other BYMA CEDEARs, local stocks, peso bonds, and LECAPs are quoted in ARS.
 */
export function resolveInvestmentCurrency(
  symbol: string,
  kind: MarketAssetKind,
): InvestmentQuoteCurrency {
  const normalized = symbol.trim().toUpperCase();
  if (kind === 'BONO' && /[DC]$/.test(normalized)) {
    return 'USD';
  }
  return 'ARS';
}

export function formatArs(value: number): string {
  return new Intl.NumberFormat('es-AR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value);
}

export function formatUsdInvestment(value: number): string {
  return new Intl.NumberFormat('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value);
}

export function formatArsWithSymbol(value: number | null): string {
  return value !== null && Number.isFinite(value) && value > 0 ? `$ ${formatArs(value)}` : '--';
}

export function formatInvestmentAmount(value: number, currency: InvestmentQuoteCurrency): string {
  const abs = Math.abs(value);
  const prefix = value < 0 ? '-' : '';
  if (currency === 'USD') {
    return `${prefix}US$ ${formatUsdInvestment(abs)}`;
  }
  return `${prefix}$ ${formatArs(abs)}`;
}

export function formatInvestmentSignedAmount(
  value: number,
  currency: InvestmentQuoteCurrency,
): string {
  const abs = Math.abs(value);
  const sign = value >= 0 ? '+' : '-';
  if (currency === 'USD') {
    return `${sign}US$ ${formatUsdInvestment(abs)}`;
  }
  return `${sign}$ ${formatArs(abs)}`;
}
