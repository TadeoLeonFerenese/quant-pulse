import type { ReactNode } from 'react';
import { normalizeCryptoSymbol } from '@/domain/crypto/types';

export type CryptoIconSize = 'sm' | 'md';

export interface CryptoAssetMeta {
  readonly name: string;
  readonly accent: string;
}

export interface CryptoIconProps {
  readonly symbol: string;
  readonly size?: CryptoIconSize;
}

const CRYPTO_META_MAP: Readonly<Record<string, CryptoAssetMeta>> = {
  BTC: { name: 'Bitcoin', accent: '#F7931A' },
  ETH: { name: 'Ethereum', accent: '#627EEA' },
  ADA: { name: 'Cardano', accent: '#3B82F6' },
  SOL: { name: 'Solana', accent: '#14F195' },
  BNB: { name: 'BNB', accent: '#F3BA2F' },
  XRP: { name: 'XRP', accent: '#CBD5E1' },
  LINK: { name: 'Chainlink', accent: '#375BD2' },
  AVAX: { name: 'Avalanche', accent: '#E84142' },
  DOT: { name: 'Polkadot', accent: '#E6007A' },
  DOGE: { name: 'Dogecoin', accent: '#C2A633' },
  ARB: { name: 'Arbitrum', accent: '#28A0F0' },
  OP: { name: 'Optimism', accent: '#FF0420' },
  MATIC: { name: 'Polygon', accent: '#8247E5' },
  POL: { name: 'Polygon', accent: '#8247E5' },
  ATOM: { name: 'Cosmos', accent: '#94A3B8' },
  NEAR: { name: 'NEAR', accent: '#00EC97' },
  SUI: { name: 'Sui', accent: '#4DA2FF' },
  LTC: { name: 'Litecoin', accent: '#A6A9AA' },
  UNI: { name: 'Uniswap', accent: '#FF007A' },
  AAVE: { name: 'Aave', accent: '#B6509E' },
  TON: { name: 'Toncoin', accent: '#0098EA' },
  USDT: { name: 'Tether', accent: '#26A17B' },
  USDC: { name: 'USD Coin', accent: '#2775CA' },
};

const FALLBACK_ACCENTS: readonly string[] = [
  '#38BDF8',
  '#34D399',
  '#A78BFA',
  '#FBBF24',
  '#FB7185',
  '#60A5FA',
];

function resolveFallbackAccent(symbol: string): string {
  let hash = 0;
  for (let idx = 0; idx < symbol.length; idx += 1) {
    hash = (hash * 31 + symbol.charCodeAt(idx)) % 10_000;
  }
  return FALLBACK_ACCENTS[hash % FALLBACK_ACCENTS.length] ?? '#38BDF8';
}

export function getCryptoMeta(symbol: string): CryptoAssetMeta {
  const normalized = normalizeCryptoSymbol(symbol);
  const known = CRYPTO_META_MAP[normalized];
  if (known !== undefined) {
    return known;
  }
  return {
    name: normalized,
    accent: resolveFallbackAccent(normalized),
  };
}

function renderCryptoGlyph(symbol: string, svgClass: string): ReactNode {
  switch (symbol) {
    case 'BTC':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={svgClass} aria-hidden="true">
          <path
            d="M9.2 6.2h4.4a2.8 2.8 0 0 1 0 5.6H9.2V6.2Zm0 5.6h5a3 3 0 0 1 0 6H9.2v-6Z"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <path
            d="M10.5 4v2.2M13.5 4v2.2M10.5 17.8V20M13.5 17.8V20M7.5 6.2h1.7M7.5 17.8h1.7"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
          />
        </svg>
      );
    case 'ETH':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={svgClass} aria-hidden="true">
          <path
            d="M12 3.2 6.5 12.2 12 15.5l5.5-3.3L12 3.2Z"
            fill="currentColor"
            fillOpacity="0.9"
          />
          <path
            d="M12 16.8 6.5 13.6 12 21l5.5-7.4L12 16.8Z"
            fill="currentColor"
            fillOpacity="0.58"
          />
        </svg>
      );
    case 'ADA':
      return (
        <svg viewBox="0 0 24 24" fill="currentColor" className={svgClass} aria-hidden="true">
          <circle cx="12" cy="8.2" r="1.45" />
          <circle cx="15.3" cy="10.1" r="1.45" />
          <circle cx="15.3" cy="13.9" r="1.45" />
          <circle cx="12" cy="15.8" r="1.45" />
          <circle cx="8.7" cy="13.9" r="1.45" />
          <circle cx="8.7" cy="10.1" r="1.45" />
          <circle cx="12" cy="4.4" r="0.95" fillOpacity="0.72" />
          <circle cx="18.6" cy="8.2" r="0.95" fillOpacity="0.72" />
          <circle cx="18.6" cy="15.8" r="0.95" fillOpacity="0.72" />
          <circle cx="12" cy="19.6" r="0.95" fillOpacity="0.72" />
          <circle cx="5.4" cy="15.8" r="0.95" fillOpacity="0.72" />
          <circle cx="5.4" cy="8.2" r="0.95" fillOpacity="0.72" />
        </svg>
      );
    case 'SOL':
      return (
        <svg viewBox="0 0 24 24" fill="currentColor" className={svgClass} aria-hidden="true">
          <path d="M6.4 6.6h12.2l-2 2.4H4.4l2-2.4Z" />
          <path d="M4.4 10.8h12.2l2 2.4H6.4l-2-2.4Z" fillOpacity="0.82" />
          <path d="M6.4 15h12.2l-2 2.4H4.4l2-2.4Z" />
        </svg>
      );
    case 'BNB':
      return (
        <svg viewBox="0 0 24 24" fill="currentColor" className={svgClass} aria-hidden="true">
          <path d="M12 4.2 15.8 8l-1.5 1.5L12 7.2 9.7 9.5 8.2 8 12 4.2Z" />
          <path d="M12 19.8 8.2 16l1.5-1.5 2.3 2.3 2.3-2.3 1.5 1.5-3.8 3.8Z" />
          <path d="M12 9.7 14.3 12 12 14.3 9.7 12 12 9.7Z" />
          <path d="M6.4 10.3 8.1 12l-1.7 1.7L4.7 12l1.7-1.7Z" />
          <path d="M17.6 10.3 19.3 12l-1.7 1.7L15.9 12l1.7-1.7Z" />
        </svg>
      );
    case 'XRP':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={svgClass} aria-hidden="true">
          <path
            d="M5.5 6.5 10.2 11a2.6 2.6 0 0 0 3.6 0l4.7-4.5M5.5 17.5 10.2 13a2.6 2.6 0 0 1 3.6 0l4.7 4.5"
            stroke="currentColor"
            strokeWidth="2.1"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );
    case 'LINK':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={svgClass} aria-hidden="true">
          <path
            d="M12 4.2 18.7 8v8L12 19.8 5.3 16V8L12 4.2Z"
            stroke="currentColor"
            strokeWidth="2.4"
            strokeLinejoin="round"
          />
        </svg>
      );
    case 'AVAX':
      return (
        <svg viewBox="0 0 24 24" fill="currentColor" className={svgClass} aria-hidden="true">
          <path d="M11.6 5.2 5.2 17.5h3.5l2.9-5.8 1.9 3.7h3.2L11.6 5.2Z" />
          <path d="M15.8 13.4 13.7 17.5h4.3l-2.2-4.1Z" fillOpacity="0.82" />
        </svg>
      );
    case 'DOT':
      return (
        <svg viewBox="0 0 24 24" fill="currentColor" className={svgClass} aria-hidden="true">
          <ellipse cx="12" cy="5.8" rx="2.1" ry="1.5" />
          <ellipse cx="12" cy="18.2" rx="2.1" ry="1.5" />
          <ellipse cx="6.6" cy="8.9" rx="1.6" ry="2" transform="rotate(-30 6.6 8.9)" />
          <ellipse cx="17.4" cy="15.1" rx="1.6" ry="2" transform="rotate(-30 17.4 15.1)" />
          <ellipse cx="17.4" cy="8.9" rx="1.6" ry="2" transform="rotate(30 17.4 8.9)" />
          <ellipse cx="6.6" cy="15.1" rx="1.6" ry="2" transform="rotate(30 6.6 15.1)" />
        </svg>
      );
    case 'SUI':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={svgClass} aria-hidden="true">
          <path
            d="M12 4.2C9.2 7.8 6.8 11 6.8 14.1a5.2 5.2 0 1 0 10.4 0c0-3.1-2.4-6.3-5.2-9.9Z"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinejoin="round"
          />
        </svg>
      );
    case 'LTC':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={svgClass} aria-hidden="true">
          <path
            d="M11.6 5.5 8.8 17.5h7.6M7.2 12.6l6.2-2.2"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );
    case 'USDT':
    case 'USDC':
      return (
        <svg viewBox="0 0 24 24" fill="none" className={svgClass} aria-hidden="true">
          <path
            d="M7 7.2h10M12 7.2v10.2M6.8 11.4c0 1.4 2.3 2.4 5.2 2.4s5.2-1 5.2-2.4"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
          />
        </svg>
      );
    default:
      return null;
  }
}

const SIZE_STYLES: Readonly<
  Record<CryptoIconSize, { readonly box: string; readonly svg: string; readonly mono: string }>
> = {
  sm: { box: 'h-6 w-6', svg: 'h-3.5 w-3.5', mono: 'text-[9px]' },
  md: { box: 'h-8 w-8', svg: 'h-4.5 w-4.5', mono: 'text-[10px]' },
};

export function CryptoIcon({ symbol, size = 'md' }: CryptoIconProps) {
  const normalized = normalizeCryptoSymbol(symbol);
  const meta = getCryptoMeta(normalized);
  const styles = SIZE_STYLES[size];
  const glyph = renderCryptoGlyph(normalized, styles.svg);

  return (
    <span
      data-crypto-icon={normalized}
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
