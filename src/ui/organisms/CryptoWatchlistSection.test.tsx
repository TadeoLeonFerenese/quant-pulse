import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type { CryptoMarketSnapshot, CryptoRiskEvaluation } from '@/domain/crypto/types';
import { CryptoWatchlistSection, type CryptoWatchlistItem } from './CryptoWatchlistSection';

const makeItem = (
  symbol: string,
  signal: CryptoRiskEvaluation['signal'] = 'VIABLE_ENTRY',
): CryptoWatchlistItem => {
  const snapshot: CryptoMarketSnapshot = {
    symbol,
    pair: `${symbol}USDT`,
    markPrice: symbol === 'ADA' ? 0.62 : 100,
    fundingRate: 0.0001,
    openInterest: 100_000,
    openInterestChangePct: 0.02,
    dailyCloses: Array.from({ length: 25 }, () => 1),
    capturedAtMs: 1_000,
  };

  const evaluation: CryptoRiskEvaluation = {
    symbol,
    signal,
    canRecommendArbitrage: signal !== 'BLOCKED',
    headline: `${symbol}: evaluación`,
    regime: {
      status: 'READY',
      regime: 'RANGE_LOW_VOL',
      trendDirection: 'FLAT',
      volatility: 0.01,
      efficiencyRatio: 0.2,
      cumulativeReturnPct: 0.01,
      latestReturn: 0.002,
    },
    fundingCascade: {
      level: signal === 'CASCADE_WARNING' ? 'CASCADE_LONG_SQUEEZE' : 'NORMAL',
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

  return { symbol, snapshot, evaluation };
};

const fourteenItems = [
  'BTC',
  'ETH',
  'ADA',
  'SOL',
  'BNB',
  'XRP',
  'LINK',
  'DOGE',
  'SUI',
  'DOT',
  'TON',
  'LTC',
  'UNI',
  'AAVE',
].map((sym) => makeItem(sym));

describe('CryptoWatchlistSection', () => {
  it('shows a long scrollable list (12 initial items) with Ver más (remaining) pagination and h-fit layout', async () => {
    const user = userEvent.setup();

    const { container } = render(
      <CryptoWatchlistSection items={fourteenItems} onOpenManageModal={vi.fn()} />,
    );

    expect(container.querySelector('section')?.className).toContain('h-fit');
    expect(container.querySelector('section')?.className).not.toContain('min-h-[');

    const rowsInitial = container.querySelectorAll('[data-symbol]');
    expect(rowsInitial).toHaveLength(12);

    const moreBtn = screen.getByRole('button', { name: /Ver más \(2\)/i });
    await user.click(moreBtn);
    expect(container.querySelectorAll('[data-symbol]')).toHaveLength(14);
  });

  it('supports filtering by Seguimiento, toggling tracking in 1 tap, showing portfolio P&L summary, and rendering Fear & Greed thermometer', async () => {
    const user = userEvent.setup();
    const onToggleTrack = vi.fn();
    const onSaveTracking = vi.fn();

    const { container } = render(
      <CryptoWatchlistSection
        items={fourteenItems.slice(0, 6)}
        tracked={{
          BTC: {
            symbol: 'BTC',
            entryPrice: 80,
            quantity: 2,
            targetPrice: 95,
            updatedAtMs: 1_000,
          },
          ADA: { symbol: 'ADA', updatedAtMs: 1_000 },
        }}
        fearGreed={{
          current: { value: 26, zone: 'FEAR', timestampMs: 1_700_000_000_000 },
          previousDay: { value: 30, zone: 'FEAR', timestampMs: 1_699_913_600_000 },
          lastWeek: null,
          lastMonth: null,
          history: [{ value: 26, zone: 'FEAR', timestampMs: 1_700_000_000_000 }],
          capturedAtMs: 1_700_000_005_000,
        }}
        onToggleTrack={onToggleTrack}
        onSaveTracking={onSaveTracking}
        onOpenManageModal={vi.fn()}
      />,
    );

    // Fear & Greed thermometer renders at top of crypto section
    expect(screen.getByText('Termómetro Miedo y Codicia')).toBeInTheDocument();
    expect(screen.getByText('26')).toBeInTheDocument();

    // Default tab is Todas (6)
    expect(container.querySelectorAll('[data-symbol]')).toHaveLength(6);

    // Track ETH in 1 tap
    await user.click(screen.getByRole('button', { name: 'Seguir ETH' }));
    expect(onToggleTrack).toHaveBeenCalledWith('ETH');

    // Switch to Seguimiento tab -> only BTC & ADA + portfolio summary + alert count
    await user.click(screen.getByRole('button', { name: /^Seguimiento/i }));
    const trackedRows = container.querySelectorAll('[data-symbol]');
    expect(Array.from(trackedRows).map((el) => el.getAttribute('data-symbol'))).toEqual([
      'BTC',
      'ADA',
    ]);
    expect(screen.getByText('$200.00')).toBeInTheDocument();
    expect(screen.getByText('1 alerta de precio alcanzada')).toBeInTheDocument();

    // Open tracking config modal for ADA and save entry price
    await user.click(screen.getByRole('button', { name: 'Configurar seguimiento de ADA' }));
    await user.type(screen.getByLabelText(/Precio de entrada/i), '0.50');
    await user.click(screen.getByRole('button', { name: /Guardar seguimiento/i }));
    expect(onSaveTracking).toHaveBeenCalledWith({ symbol: 'ADA', entryPrice: 0.5 });
  });

  it('keeps the list compact and opens a detail sheet with funding/OI squeeze, VaR and R:R on tap', async () => {
    const user = userEvent.setup();

    render(
      <CryptoWatchlistSection
        items={[makeItem('ADA', 'CASCADE_WARNING'), makeItem('BTC', 'BLOCKED')]}
        onOpenManageModal={vi.fn()}
      />,
    );

    expect(screen.queryByText('Riesgo Long Squeeze')).not.toBeInTheDocument();
    expect(screen.queryByText('3.75:1')).not.toBeInTheDocument();
    expect(screen.getByText('Bloqueado')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Ver detalle de ADA' }));

    const dialog = screen.getByRole('dialog', { name: 'ADA · Cardano' });
    expect(dialog).toBeInTheDocument();
    expect(screen.getByText('Riesgo Long Squeeze')).toBeInTheDocument();
    expect(screen.getByText('3.20%')).toBeInTheDocument();
    expect(screen.getByText('5.50%')).toBeInTheDocument();
    expect(screen.getByText('3.75:1')).toBeInTheDocument();

    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});
