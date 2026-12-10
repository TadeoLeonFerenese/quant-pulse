import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type { EvaluatedInvestmentAsset } from '@/domain/investments/types';
import { InvestmentAssetRow } from './InvestmentAssetRow';

const nvda: EvaluatedInvestmentAsset = {
  quote: { symbol: 'NVDA', kind: 'CEDEAR', price: 18500, bid: 18480, ask: 18520, pctChange: -2.4 },
  evaluation: {
    symbol: 'NVDA',
    kind: 'CEDEAR',
    signal: 'OPPORTUNITY',
    spreadPct: 0.22,
    plainSummary: 'NVDA retrocedió en el día: puede ser un buen punto de entrada escalonada.',
  },
};

describe('InvestmentAssetRow', () => {
  it('shows only ticker, type, price, daily change and signal (summary lives in the detail)', () => {
    render(<InvestmentAssetRow asset={nvda} />);

    expect(screen.getByText('NVDA')).toBeInTheDocument();
    expect(screen.getByText('CEDEAR')).toBeInTheDocument();
    expect(screen.getByText('18.500,00')).toBeInTheDocument();
    expect(screen.getByText('-2.40%')).toBeInTheDocument();
    expect(screen.getByText('Buen punto')).toBeInTheDocument();
    expect(screen.queryByText(/buen punto de entrada escalonada/)).not.toBeInTheDocument();
  });

  it('opens detail via a dedicated button and keeps the tracking toggle as a sibling (no nested buttons)', async () => {
    const user = userEvent.setup();
    const onSelect = vi.fn();
    const onToggleTrack = vi.fn();

    const { container } = render(
      <InvestmentAssetRow
        asset={nvda}
        isTracked
        onSelect={onSelect}
        onToggleTrack={onToggleTrack}
      />,
    );

    await user.click(screen.getByRole('button', { name: 'Ver detalle de NVDA' }));
    expect(onSelect).toHaveBeenCalledWith(nvda);

    await user.click(screen.getByRole('button', { name: 'Quitar NVDA de seguimiento' }));
    expect(onToggleTrack).toHaveBeenCalledWith('NVDA');
    expect(onSelect).toHaveBeenCalledTimes(1);

    expect(container.querySelector('button button')).toBeNull();
  });

  it('shows ARS P&L, target/stop alert badge, and edit action inside Seguimiento strip', async () => {
    const user = userEvent.setup();
    const onConfigureTracking = vi.fn();

    render(
      <InvestmentAssetRow
        asset={nvda}
        isTracked
        showTrackingDetails
        trackingEntry={{
          symbol: 'NVDA',
          entryPrice: 15_000,
          quantity: 10,
          targetPrice: 18_000,
          stopLossPrice: 13_000,
          note: 'Largo plazo',
          updatedAtMs: 1_000,
        }}
        trackingMetrics={{
          symbol: 'NVDA',
          currentPrice: 18_500,
          entryPrice: 15_000,
          quantity: 10,
          investedUsd: 150_000,
          currentValueUsd: 185_000,
          pnlUsd: 35_000,
          pnlPct: 35_000 / 150_000,
          targetPrice: 18_000,
          distanceToTargetPct: (18_000 - 18_500) / 18_500,
          stopLossPrice: 13_000,
          distanceToStopPct: (18_500 - 13_000) / 18_500,
          rangeProgressPct: 1,
          alertStatus: 'TARGET_HIT',
        }}
        onConfigureTracking={onConfigureTracking}
      />,
    );

    expect(screen.getByText(/P&L \+\$ 35\.000,00 \(\+23\.33%\)/)).toBeInTheDocument();
    expect(screen.getByText('Objetivo alcanzado')).toBeInTheDocument();
    expect(screen.getByText('Largo plazo')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Editar seguimiento de NVDA' }));
    expect(onConfigureTracking).toHaveBeenCalledWith(nvda);
  });

  it('shows a neutral placeholder when the quote has no price', () => {
    render(
      <InvestmentAssetRow
        asset={{
          quote: { ...nvda.quote, price: 0, pctChange: null },
          evaluation: { ...nvda.evaluation, signal: 'BLOCKED' },
        }}
      />,
    );

    expect(screen.getByText('Sin cotización')).toBeInTheDocument();
    expect(screen.getByText('Sin datos')).toBeInTheDocument();
  });
});
