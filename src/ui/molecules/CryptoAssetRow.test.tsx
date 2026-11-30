import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { CryptoMarketSnapshot, CryptoRiskEvaluation } from '@/domain/crypto/types';
import { CryptoAssetRow } from './CryptoAssetRow';

const sampleSnapshot: CryptoMarketSnapshot = {
  symbol: 'ADA',
  pair: 'ADAUSDT',
  markPrice: 0.6245,
  fundingRate: 0.0001,
  openInterest: 150_000,
  openInterestChangePct: 0.02,
  dailyCloses: [0.55, 0.56, 0.57, 0.58, 0.6, 0.61, 0.6245],
  capturedAtMs: 1_000,
};

const sampleEval: CryptoRiskEvaluation = {
  symbol: 'ADA',
  signal: 'VIABLE_ENTRY',
  canRecommendArbitrage: true,
  headline: 'ADA viable',
  regime: {
    status: 'READY',
    regime: 'RANGE_LOW_VOL',
    trendDirection: 'UP',
    volatility: 0.012,
    efficiencyRatio: 0.35,
    cumulativeReturnPct: 0.135,
    latestReturn: 0.0235,
  },
  fundingCascade: {
    level: 'NORMAL',
    fundingRate: 0.0001,
    openInterestChangePct: 0.02,
  },
  varAsymmetry: {
    status: 'READY',
    parametricVaR95: 0.03,
    parametricVaR99: 0.05,
    historicalVaR95: 0.032,
    historicalVaR99: 0.055,
    conservativeDownsideRiskPct: 0.032,
    upsideRewardPct: 0.12,
    rewardToRiskRatio: 3.75,
    isAsymmetricallyViable: true,
  },
};

describe('CryptoAssetRow', () => {
  it('renders dedicated CryptoIcon, asset name, split USD price, MiniSparkline, and 3-column risk footer', () => {
    const { container } = render(
      <CryptoAssetRow symbol="ADA" snapshot={sampleSnapshot} evaluation={sampleEval} />,
    );

    expect(container.querySelector('[data-crypto-icon="ADA"]')).toBeInTheDocument();
    expect(screen.getByText('ADA')).toBeInTheDocument();
    expect(screen.getByText('Cardano')).toBeInTheDocument();
    expect(container.querySelector('svg[data-sparkline="up"]')).toBeInTheDocument();
    expect(screen.getByText('Entrada viable')).toBeInTheDocument();
    expect(screen.getByText('3.20%')).toBeInTheDocument();
    expect(screen.getByText('5.50%')).toBeInTheDocument();
    expect(screen.getByText('3.75:1')).toBeInTheDocument();
    expect(container.textContent).not.toMatch(/[\u{1F300}-\u{1FAFF}]/u);
  });

  it('renders CryptoIcon even when snapshot is missing (BLOCKED fallback)', () => {
    const { container } = render(<CryptoAssetRow symbol="BTC" snapshot={null} evaluation={null} />);

    expect(container.querySelector('[data-crypto-icon="BTC"]')).toBeInTheDocument();
    expect(screen.getByText('Bitcoin')).toBeInTheDocument();
    expect(screen.getByText('Sin datos verificados')).toBeInTheDocument();
    expect(screen.getByText('Bloqueado')).toBeInTheDocument();
  });
});
