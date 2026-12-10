import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type { OhlcCandle } from '@/domain/charts/types';
import type { CryptoMarketSnapshot, CryptoRiskEvaluation } from '@/domain/crypto/types';
import { CryptoDetailSheet } from './CryptoDetailSheet';

const sampleDailyCandles: readonly OhlcCandle[] = [
  {
    timestampMs: Date.UTC(2026, 11, 1),
    dateLabel: '01/12',
    open: 0.55,
    high: 0.58,
    low: 0.54,
    close: 0.57,
    volume: 100_000,
  },
  {
    timestampMs: Date.UTC(2026, 11, 2),
    dateLabel: '02/12',
    open: 0.57,
    high: 0.61,
    low: 0.56,
    close: 0.6,
    volume: 120_000,
  },
  {
    timestampMs: Date.UTC(2026, 11, 3),
    dateLabel: '03/12',
    open: 0.6,
    high: 0.63,
    low: 0.59,
    close: 0.6245,
    volume: 140_000,
  },
];

const snapshot: CryptoMarketSnapshot = {
  symbol: 'ADA',
  pair: 'ADAUSDT',
  markPrice: 0.6245,
  fundingRate: 0.0001,
  openInterest: 150_000_000,
  openInterestChangePct: 0.02,
  dailyCloses: [0.55, 0.56, 0.57, 0.58, 0.6, 0.61, 0.6245],
  dailyCandles: sampleDailyCandles,
  capturedAtMs: 1_000,
};

const evaluation: CryptoRiskEvaluation = {
  symbol: 'ADA',
  signal: 'CASCADE_WARNING',
  canRecommendArbitrage: true,
  headline: 'ADA: funding extremo con OI en alza',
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
    level: 'CASCADE_LONG_SQUEEZE',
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

describe('CryptoDetailSheet', () => {
  it('renders nothing when no asset is selected', () => {
    render(<CryptoDetailSheet item={null} onClose={vi.fn()} />);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('shows the full analysis: headline, regime, funding/OI and VaR asymmetry blocks', () => {
    render(<CryptoDetailSheet item={{ symbol: 'ADA', snapshot, evaluation }} onClose={vi.fn()} />);

    const dialog = screen.getByRole('dialog', { name: 'ADA · Cardano' });
    expect(dialog).toHaveAttribute('data-placement', 'sheet');

    expect(screen.getByText('ADA: funding extremo con OI en alza')).toBeInTheDocument();
    expect(screen.getByText('Cascada')).toBeInTheDocument();

    // Régimen
    expect(screen.getByText('Rango baja vol.')).toBeInTheDocument();
    expect(screen.getByText('Alcista')).toBeInTheDocument();
    expect(screen.getByText('1.20%')).toBeInTheDocument();
    expect(screen.getByText('+13.50%')).toBeInTheDocument();

    // Funding & OI
    expect(screen.getByText('Riesgo Long Squeeze')).toBeInTheDocument();
    expect(screen.getByText('0.0100%')).toBeInTheDocument();
    expect(screen.getByText('150.0M')).toBeInTheDocument();
    expect(screen.getByText('+2.00%')).toBeInTheDocument();

    // VaR
    expect(screen.getByText('3.20%')).toBeInTheDocument();
    expect(screen.getByText('5.50%')).toBeInTheDocument();
    expect(screen.getByText('12.00%')).toBeInTheDocument();
    expect(screen.getByText('3.75:1')).toBeInTheDocument();

    // Candlestick chart renders immediately from dailyCandles and can toggle to Línea
    expect(document.querySelector('svg[data-chart="candlestick"]')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Línea' })).toBeInTheDocument();
  });

  it('loads on-demand candlestick intervals (e.g. 4H) via loadCandles callback', async () => {
    const user = userEvent.setup();
    const loadCandles = vi.fn().mockResolvedValue({
      ok: true,
      data: [
        {
          timestampMs: Date.UTC(2026, 11, 3, 8, 0),
          dateLabel: '03/12 08:00',
          open: 0.61,
          high: 0.64,
          low: 0.6,
          close: 0.635,
          volume: 40_000,
        },
        {
          timestampMs: Date.UTC(2026, 11, 3, 12, 0),
          dateLabel: '03/12 12:00',
          open: 0.635,
          high: 0.65,
          low: 0.62,
          close: 0.625,
          volume: 55_000,
        },
      ],
    });

    render(
      <CryptoDetailSheet
        item={{ symbol: 'ADA', snapshot, evaluation }}
        loadCandles={loadCandles}
        onClose={vi.fn()}
      />,
    );

    await user.click(screen.getByRole('button', { name: '4H' }));

    await waitFor(() => {
      expect(loadCandles).toHaveBeenCalledWith('ADA', '4h');
    });
    expect((await screen.findAllByText('03/12 12:00')).length).toBeGreaterThan(0);
  });

  it('explains insufficient history instead of showing fake numbers', () => {
    render(
      <CryptoDetailSheet
        item={{
          symbol: 'ADA',
          snapshot,
          evaluation: {
            ...evaluation,
            regime: { status: 'INSUFFICIENT_HISTORY', requiredSamples: 20, availableSamples: 7 },
            varAsymmetry: {
              status: 'INSUFFICIENT_HISTORY',
              requiredSamples: 20,
              availableSamples: 6,
            },
          },
        }}
        onClose={vi.fn()}
      />,
    );

    expect(screen.getByText(/Historial insuficiente \(7\/20 muestras\)/)).toBeInTheDocument();
    expect(screen.getByText(/Historial insuficiente \(6\/20 retornos\)/)).toBeInTheDocument();
    expect(screen.queryByText('3.75:1')).not.toBeInTheDocument();
  });

  it('closes with the close button, displays tracking summary, and toggles tracking from inside the detail sheet', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    const onToggleTrack = vi.fn();
    const onConfigureTracking = vi.fn();
    render(
      <CryptoDetailSheet
        item={{ symbol: 'ADA', snapshot, evaluation }}
        isTracked={false}
        onToggleTrack={onToggleTrack}
        onConfigureTracking={onConfigureTracking}
        onClose={onClose}
      />,
    );

    await user.click(screen.getByRole('button', { name: /Configurar seguimiento/i }));
    expect(onConfigureTracking).toHaveBeenCalledWith('ADA');

    await user.click(screen.getByRole('button', { name: /Seguir moneda/i }));
    expect(onToggleTrack).toHaveBeenCalledWith('ADA');

    await user.click(screen.getByRole('button', { name: 'Cerrar' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
