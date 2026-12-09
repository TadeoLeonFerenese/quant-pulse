import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  ShieldAlert,
  TrendingDown,
  type LucideIcon,
} from 'lucide-react';
import type { CryptoSignalLevel } from '@/domain/crypto/types';
import type { FundingCascadeLevel, MarketRegime, TrendDirection } from '@/domain/math/cryptoRisk';
import type { SparklineTrend } from '@/ui/atoms/MiniSparkline';
import type { StatusPillTone } from '@/ui/atoms/StatusPill';

export interface CryptoSignalMeta {
  readonly label: string;
  readonly tone: StatusPillTone;
  readonly Icon: LucideIcon;
  /** Text color for the compact inline indicator used inside list rows. */
  readonly textClass: string;
}

export const CRYPTO_SIGNAL_META: Readonly<Record<CryptoSignalLevel, CryptoSignalMeta>> = {
  VIABLE_ENTRY: {
    label: 'Entrada viable',
    tone: 'success',
    Icon: CheckCircle2,
    textClass: 'text-emerald-400',
  },
  WAIT: { label: 'Esperar', tone: 'neutral', Icon: Clock, textClass: 'text-slate-400' },
  CASCADE_WARNING: {
    label: 'Cascada',
    tone: 'warning',
    Icon: AlertTriangle,
    textClass: 'text-amber-300',
  },
  EXIT_PANIC: { label: 'Pánico', tone: 'danger', Icon: TrendingDown, textClass: 'text-rose-400' },
  BLOCKED: { label: 'Bloqueado', tone: 'danger', Icon: ShieldAlert, textClass: 'text-rose-400' },
};

export const REGIME_LABELS: Readonly<Record<MarketRegime, string>> = {
  RANGE_LOW_VOL: 'Rango baja vol.',
  STRONG_TREND: 'Tendencia fuerte',
  PANIC_LIQUIDATION: 'Pánico / Liquidación',
};

export const TREND_LABELS: Readonly<Record<TrendDirection, string>> = {
  UP: 'Alcista',
  DOWN: 'Bajista',
  FLAT: 'Lateral',
};

export const FUNDING_LABELS: Readonly<Record<FundingCascadeLevel, string>> = {
  NORMAL: 'Funding normal',
  ELEVATED: 'Funding/OI elevado',
  CASCADE_LONG_SQUEEZE: 'Riesgo Long Squeeze',
  CASCADE_SHORT_SQUEEZE: 'Riesgo Short Squeeze',
};

export function formatUsdPrice(price: number): string {
  const decimals = price >= 100 ? 2 : price >= 1 ? 3 : 4;
  return new Intl.NumberFormat('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(price);
}

/** Formats a ratio (0.032) as a percentage string (3.20%). */
export function formatRatioPct(value: number, digits = 2): string {
  return `${(value * 100).toFixed(digits)}%`;
}

/** Formats a ratio (0.135) as a signed percentage string (+13.50%). */
export function formatSignedRatioPct(value: number, digits = 2): string {
  return `${value >= 0 ? '+' : ''}${(value * 100).toFixed(digits)}%`;
}

export function formatCompactNumber(value: number): string {
  const abs = Math.abs(value);
  if (abs >= 1e9) return `${(value / 1e9).toFixed(1)}B`;
  if (abs >= 1e6) return `${(value / 1e6).toFixed(1)}M`;
  if (abs >= 1e3) return `${(value / 1e3).toFixed(1)}K`;
  return value.toFixed(0);
}

/** Daily change of the last close vs the previous one, as a ratio (0.0238 = +2.38%). */
export function computeDailyChangeRatio(dailyCloses: readonly number[]): number | null {
  if (dailyCloses.length < 2) {
    return null;
  }
  const prev = dailyCloses[dailyCloses.length - 2];
  const curr = dailyCloses[dailyCloses.length - 1];
  if (
    prev === undefined ||
    curr === undefined ||
    !Number.isFinite(prev) ||
    !Number.isFinite(curr)
  ) {
    return null;
  }
  if (prev <= 0) {
    return null;
  }
  return (curr - prev) / prev;
}

export function resolveSparklineTrend(dailyCloses: readonly number[]): SparklineTrend {
  const clean = dailyCloses.filter((value) => Number.isFinite(value)).slice(-24);
  if (clean.length < 2) {
    return 'flat';
  }
  const first = clean[0] ?? 0;
  const last = clean[clean.length - 1] ?? first;
  if (last - first > 1e-9) {
    return 'up';
  }
  if (first - last > 1e-9) {
    return 'down';
  }
  return 'flat';
}

export function formatClockTime(capturedAtMs: number): string {
  return new Date(capturedAtMs).toLocaleTimeString('es-AR', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });
}
