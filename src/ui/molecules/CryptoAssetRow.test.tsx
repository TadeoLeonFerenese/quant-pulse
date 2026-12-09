import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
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
  it('renders only the essentials: icon, name, price, daily change, signal and sparkline', () => {
    const { container } = render(
      <CryptoAssetRow symbol="ADA" snapshot={sampleSnapshot} evaluation={sampleEval} />,
    );

    expect(container.querySelector('[data-crypto-icon="ADA"]')).toBeInTheDocument();
    expect(screen.getByText('ADA')).toBeInTheDocument();
    expect(screen.getByText('Cardano')).toBeInTheDocument();
    expect(screen.getByText('0.6245')).toBeInTheDocument();
    expect(screen.getByText('+2.38%')).toBeInTheDocument();
    expect(screen.getByText('Entrada viable')).toBeInTheDocument();
    expect(container.querySelector('svg[data-sparkline="up"]')).toBeInTheDocument();
    expect(container.textContent).not.toMatch(/[\u{1F300}-\u{1FAFF}]/u);
  });

  it('keeps advanced risk metrics (VaR, R:R, regime, funding) out of the compact row', () => {
    render(<CryptoAssetRow symbol="ADA" snapshot={sampleSnapshot} evaluation={sampleEval} />);

    expect(screen.queryByText('3.20%')).not.toBeInTheDocument();
    expect(screen.queryByText('3.75:1')).not.toBeInTheDocument();
    expect(screen.queryByText('Rango baja vol.')).not.toBeInTheDocument();
    expect(screen.queryByText('Funding normal')).not.toBeInTheDocument();
  });

  it('is a single tappable button with a sibling favorite star button (no nested buttons)', async () => {
    const user = userEvent.setup();
    const onSelect = vi.fn();
    const onToggleFavorite = vi.fn();

    const { container } = render(
      <CryptoAssetRow
        symbol="ADA"
        snapshot={sampleSnapshot}
        evaluation={sampleEval}
        isFavorite
        onSelect={onSelect}
        onToggleFavorite={onToggleFavorite}
      />,
    );

    await user.click(screen.getByRole('button', { name: 'Ver detalle de ADA' }));
    expect(onSelect).toHaveBeenCalledWith('ADA');

    await user.click(screen.getByRole('button', { name: 'Quitar ADA de favoritas' }));
    expect(onToggleFavorite).toHaveBeenCalledWith('ADA');
    expect(onSelect).toHaveBeenCalledTimes(1);
    expect(container.querySelector('button button')).toBeNull();
  });

  it('does not fake affordance when onSelect is missing', () => {
    render(<CryptoAssetRow symbol="ADA" snapshot={sampleSnapshot} evaluation={sampleEval} />);

    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('renders a non-interactive BLOCKED fallback when snapshot is missing', () => {
    const { container } = render(
      <CryptoAssetRow symbol="BTC" snapshot={null} evaluation={null} onSelect={vi.fn()} />,
    );

    expect(container.querySelector('[data-crypto-icon="BTC"]')).toBeInTheDocument();
    expect(screen.getByText('Bitcoin')).toBeInTheDocument();
    expect(screen.getByText('Sin datos verificados')).toBeInTheDocument();
    expect(screen.getByText('Bloqueado')).toBeInTheDocument();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });
});
