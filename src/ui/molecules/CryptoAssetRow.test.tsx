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

  it('is a single tappable button with a sibling tracking toggle button (no nested buttons)', async () => {
    const user = userEvent.setup();
    const onSelect = vi.fn();
    const onToggleTrack = vi.fn();

    const { container } = render(
      <CryptoAssetRow
        symbol="ADA"
        snapshot={sampleSnapshot}
        evaluation={sampleEval}
        isTracked
        onSelect={onSelect}
        onToggleTrack={onToggleTrack}
      />,
    );

    await user.click(screen.getByRole('button', { name: 'Ver detalle de ADA' }));
    expect(onSelect).toHaveBeenCalledWith('ADA');

    await user.click(screen.getByRole('button', { name: 'Quitar ADA de seguimiento' }));
    expect(onToggleTrack).toHaveBeenCalledWith('ADA');
    expect(onSelect).toHaveBeenCalledTimes(1);
    expect(container.querySelector('button button')).toBeNull();
  });

  it('renders live P&L, target/stop alerts, and edit button inside Seguimiento details strip', async () => {
    const user = userEvent.setup();
    const onConfigureTracking = vi.fn();

    render(
      <CryptoAssetRow
        symbol="ADA"
        snapshot={sampleSnapshot}
        evaluation={sampleEval}
        isTracked
        showTrackingDetails
        trackingEntry={{
          symbol: 'ADA',
          entryPrice: 0.5,
          quantity: 1_000,
          targetPrice: 0.6,
          stopLossPrice: 0.4,
          note: 'Salida parcial',
          updatedAtMs: 1_000,
        }}
        trackingMetrics={{
          symbol: 'ADA',
          currentPrice: 0.6245,
          entryPrice: 0.5,
          quantity: 1_000,
          investedUsd: 500,
          currentValueUsd: 624.5,
          pnlUsd: 124.5,
          pnlPct: 0.249,
          targetPrice: 0.6,
          distanceToTargetPct: (0.6 - 0.6245) / 0.6245,
          stopLossPrice: 0.4,
          distanceToStopPct: (0.6245 - 0.4) / 0.6245,
          rangeProgressPct: 1,
          alertStatus: 'TARGET_HIT',
        }}
        onConfigureTracking={onConfigureTracking}
      />,
    );

    expect(screen.getByText(/P&L \+\$124\.50 \(\+24\.90%\)/)).toBeInTheDocument();
    expect(screen.getByText('Objetivo alcanzado')).toBeInTheDocument();
    expect(screen.getByText('Salida parcial')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Editar seguimiento de ADA' }));
    expect(onConfigureTracking).toHaveBeenCalledWith('ADA');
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
