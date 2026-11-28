import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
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

const defaultSevenItems = ['BTC', 'ETH', 'ADA', 'SOL', 'BNB', 'XRP', 'LINK'].map((sym) =>
  makeItem(sym),
);

function stubMatchMedia(isDesktop: boolean) {
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    configurable: true,
    value: vi.fn().mockImplementation((query: string) => ({
      matches: isDesktop,
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })),
  });
}

describe('CryptoWatchlistSection', () => {
  const originalDescriptor = Object.getOwnPropertyDescriptor(window, 'matchMedia');

  afterEach(() => {
    if (originalDescriptor !== undefined) {
      Object.defineProperty(window, 'matchMedia', originalDescriptor);
    } else {
      Reflect.deleteProperty(window, 'matchMedia');
    }
  });

  it('shows max 3 assets on mobile (BTC, ETH, ADA) with Ver más / Ver menos toggle and h-fit layout', async () => {
    stubMatchMedia(false);
    const user = userEvent.setup();

    const { container } = render(
      <CryptoWatchlistSection items={defaultSevenItems} onOpenManageModal={vi.fn()} />,
    );

    expect(container.querySelector('section')?.className).toContain('h-fit');
    expect(container.querySelector('section')?.className).not.toContain('min-h-[');

    const rowsInitial = container.querySelectorAll('[data-symbol]');
    expect(rowsInitial).toHaveLength(3);
    expect(Array.from(rowsInitial).map((el) => el.getAttribute('data-symbol'))).toEqual([
      'BTC',
      'ETH',
      'ADA',
    ]);

    const toggle = screen.getByRole('button', { name: 'Ver más' });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');

    await user.click(toggle);
    expect(container.querySelectorAll('[data-symbol]')).toHaveLength(7);
    expect(screen.getByRole('button', { name: 'Ver menos' })).toHaveAttribute(
      'aria-expanded',
      'true',
    );

    await user.click(screen.getByRole('button', { name: 'Ver menos' }));
    expect(container.querySelectorAll('[data-symbol]')).toHaveLength(3);
  });

  it('shows up to 10 assets immediately on desktop and paginates only above 10', async () => {
    stubMatchMedia(true);
    const user = userEvent.setup();

    const { container, rerender } = render(
      <CryptoWatchlistSection items={defaultSevenItems} onOpenManageModal={vi.fn()} />,
    );
    expect(container.querySelectorAll('[data-symbol]')).toHaveLength(7);
    expect(screen.queryByRole('button', { name: 'Ver más' })).not.toBeInTheDocument();

    const twelveItems = [
      ...defaultSevenItems,
      ...['AVAX', 'DOT', 'ATOM', 'NEAR', 'ARB'].map((sym) => makeItem(sym)),
    ];
    rerender(<CryptoWatchlistSection items={twelveItems} onOpenManageModal={vi.fn()} />);

    expect(container.querySelectorAll('[data-symbol]')).toHaveLength(10);
    await user.click(screen.getByRole('button', { name: 'Ver más' }));
    expect(container.querySelectorAll('[data-symbol]')).toHaveLength(12);
  });

  it('displays funding/OI cascade squeeze, VaR 95/99, R:R > 2.5:1, and per-asset BLOCKED pills', () => {
    stubMatchMedia(false);

    render(
      <CryptoWatchlistSection
        items={[makeItem('ADA', 'CASCADE_WARNING'), makeItem('BTC', 'BLOCKED')]}
        onOpenManageModal={vi.fn()}
      />,
    );

    expect(screen.getByText('Riesgo Long Squeeze')).toBeInTheDocument();
    expect(screen.getAllByText('3.20%').length).toBeGreaterThan(0);
    expect(screen.getAllByText('5.50%').length).toBeGreaterThan(0);
    expect(screen.getAllByText('3.75:1').length).toBeGreaterThan(0);
    expect(screen.getByText('Bloqueado')).toBeInTheDocument();
  });
});
