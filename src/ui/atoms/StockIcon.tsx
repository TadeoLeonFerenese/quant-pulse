import type { ReactNode } from 'react';
import type { MarketAssetKind } from '@/domain/math/investments';

export type StockIconSize = 'sm' | 'md';

export interface StockAssetMeta {
  readonly name: string;
  readonly accent: string;
}

export interface StockIconProps {
  readonly symbol: string;
  readonly kind: MarketAssetKind;
  readonly size?: StockIconSize;
}

const STOCK_META_MAP: Readonly<Record<string, StockAssetMeta>> = {
  NVDA: { name: 'NVIDIA', accent: '#76B900' },
  SONY: { name: 'Sony Group', accent: '#E2E8F0' },
  AAPL: { name: 'Apple', accent: '#E2E8F0' },
  MSFT: { name: 'Microsoft', accent: '#00A4EF' },
  GOOGL: { name: 'Alphabet', accent: '#4285F4' },
  AMZN: { name: 'Amazon', accent: '#FF9900' },
  TSLA: { name: 'Tesla', accent: '#E82127' },
  SPY: { name: 'S&P 500 ETF', accent: '#38BDF8' },
  QQQ: { name: 'Nasdaq 100', accent: '#0EA5E9' },
  MELI: { name: 'MercadoLibre', accent: '#FFE600' },
  KO: { name: 'Coca-Cola', accent: '#F40009' },
  META: { name: 'Meta', accent: '#0668E1' },
  AMD: { name: 'AMD', accent: '#ED1C24' },
  NFLX: { name: 'Netflix', accent: '#E50914' },
  DIS: { name: 'Disney', accent: '#113CCF' },
  BABA: { name: 'Alibaba', accent: '#FF6A00' },
  YPFD: { name: 'YPF', accent: '#0066B3' },
  GGAL: { name: 'Grupo Galicia', accent: '#FF6B00' },
  PAMP: { name: 'Pampa Energía', accent: '#10B981' },
  BMA: { name: 'Banco Macro', accent: '#0055A5' },
  AL30: { name: 'Bono AL30', accent: '#34D399' },
  GD30: { name: 'Bono GD30', accent: '#34D399' },
};

const KIND_FALLBACK_ACCENT: Readonly<Record<MarketAssetKind, string>> = {
  CEDEAR: '#38BDF8',
  ACCION: '#A78BFA',
  BONO: '#34D399',
  LECAP: '#FBBF24',
};

export function getStockMeta(symbol: string, kind: MarketAssetKind): StockAssetMeta {
  const normalized = symbol.trim().toUpperCase();
  const known = STOCK_META_MAP[normalized];
  if (known !== undefined) {
    return known;
  }
  return {
    name: normalized,
    accent: KIND_FALLBACK_ACCENT[kind],
  };
}

function renderStockGlyph(symbol: string, svgClass: string): ReactNode {
  switch (symbol) {
    case 'AAPL':
      return (
        <svg viewBox="0 0 24 24" fill="currentColor" className={svgClass} aria-hidden="true">
          <path d="M16.36 12.7c-.02-2.1 1.72-3.12 1.8-3.17-1-1.44-2.53-1.63-3.07-1.66-1.3-.13-2.56.78-3.22.78-.67 0-1.69-.76-2.79-.74-1.42.02-2.74.84-3.47 2.11-1.5 2.59-.38 6.42 1.06 8.52.71 1.02 1.55 2.17 2.66 2.13 1.07-.04 1.48-.69 2.77-.69 1.3 0 1.66.69 2.78.67 1.15-.02 1.88-1.04 2.58-2.07.82-1.19 1.15-2.35 1.17-2.41-.03-.01-2.24-.86-2.26-3.46ZM14.25 6.48c.58-.71.98-1.69.87-2.68-.84.04-1.88.56-2.48 1.27-.54.62-1.02 1.63-.89 2.6.94.07 1.91-.48 2.5-1.19Z" />
        </svg>
      );
    case 'MSFT':
      return (
        <svg viewBox="0 0 24 24" fill="currentColor" className={svgClass} aria-hidden="true">
          <rect x="4" y="4" width="7.2" height="7.2" rx="1" />
          <rect x="12.8" y="4" width="7.2" height="7.2" rx="1" fillOpacity="0.8" />
          <rect x="4" y="12.8" width="7.2" height="7.2" rx="1" fillOpacity="0.8" />
          <rect x="12.8" y="12.8" width="7.2" height="7.2" rx="1" fillOpacity="0.6" />
        </svg>
      );
    case 'NVDA':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={svgClass} aria-hidden="true">
          <path
            d="M4 12c2.5-4.5 6.5-6 11-5.5-3.2 1.4-5.2 3.4-5.5 5.5.4 2.2 2.4 4.1 5.5 5.5-4.5.5-8.5-1-11-5.5Zm7.5 0c1.4-2 3.8-3 6.5-2.5-1.5 1-2.3 1.8-2.3 2.5s.8 1.5 2.3 2.5c-2.7.5-5.1-.5-6.5-2.5Z"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
        </svg>
      );
    case 'TSLA':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={svgClass} aria-hidden="true">
          <path
            d="M5 7.5c4.5-1.5 9.5-1.5 14 0M12 7.5v11.5M8.5 10.5h7"
            stroke="currentColor"
            strokeWidth="2.1"
            strokeLinecap="round"
          />
        </svg>
      );
    case 'GOOGL':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={svgClass} aria-hidden="true">
          <path
            d="M19.5 12.2c0-.6-.05-1.1-.15-1.6H12v3.2h4.2c-.2 1-.8 1.9-1.7 2.5v2.1h2.7c1.6-1.5 2.3-3.6 2.3-6.2Z"
            fill="currentColor"
          />
          <path
            d="M12 19.5a7.5 7.5 0 1 1 5.1-13l-2.2 2.2A4.4 4.4 0 1 0 16.3 13"
            stroke="currentColor"
            strokeWidth="2.1"
            strokeLinecap="round"
          />
        </svg>
      );
    case 'AMZN':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={svgClass} aria-hidden="true">
          <path
            d="M5.5 14.5c3.8 3 9.2 3 13 0m-1.5-1.5 2 1.2-.8 2.2"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M8.5 10.5c0-1.7 1.4-2.8 3.5-2.8s3.5 1 3.5 2.8v2.5"
            stroke="currentColor"
            strokeWidth="1.9"
            strokeLinecap="round"
          />
        </svg>
      );
    case 'META':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={svgClass} aria-hidden="true">
          <path
            d="M4.5 14.5c0-3 1.8-6 4.2-6 1.8 0 2.7 1.8 3.3 3.5.6-1.7 1.5-3.5 3.3-3.5 2.4 0 4.2 3 4.2 6 0 2-1.2 3-2.6 3-1.8 0-3.1-2-4.9-5.2-1.8 3.2-3.1 5.2-4.9 5.2-1.4 0-2.6-1-2.6-3Z"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinejoin="round"
          />
        </svg>
      );
    case 'NFLX':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={svgClass} aria-hidden="true">
          <path
            d="M7 19V5l10 14V5"
            stroke="currentColor"
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );
    case 'MELI':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={svgClass} aria-hidden="true">
          <ellipse cx="12" cy="12" rx="8" ry="5.5" stroke="currentColor" strokeWidth="1.9" />
          <path
            d="M7.5 12c1.5-1.5 3-1.5 4.5 0s3 1.5 4.5 0"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
          />
        </svg>
      );
    case 'YPFD':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={svgClass} aria-hidden="true">
          <path
            d="M12 4.5C9.5 8.2 7.5 10.8 7.5 13.8a4.5 4.5 0 0 0 9 0c0-3-2-5.6-4.5-9.3Z"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinejoin="round"
          />
        </svg>
      );
    default:
      return null;
  }
}

const SIZE_STYLES: Readonly<
  Record<StockIconSize, { readonly box: string; readonly svg: string; readonly mono: string }>
> = {
  sm: { box: 'h-6 w-6', svg: 'h-3.5 w-3.5', mono: 'text-[9px]' },
  md: { box: 'h-8 w-8', svg: 'h-4.5 w-4.5', mono: 'text-[10px]' },
};

export function StockIcon({ symbol, kind, size = 'md' }: StockIconProps) {
  const normalized = symbol.trim().toUpperCase();
  const meta = getStockMeta(normalized, kind);
  const styles = SIZE_STYLES[size];
  const glyph = renderStockGlyph(normalized, styles.svg);

  return (
    <span
      data-stock-icon={normalized}
      aria-hidden="true"
      style={{
        color: meta.accent,
        backgroundColor: `${meta.accent}18`,
        borderColor: `${meta.accent}42`,
      }}
      className={`inline-flex shrink-0 items-center justify-center rounded-full border select-none ${styles.box}`}
    >
      {glyph !== null ? (
        glyph
      ) : (
        <span className={`font-mono font-bold tracking-tight ${styles.mono}`}>
          {normalized.slice(0, 3)}
        </span>
      )}
    </span>
  );
}
