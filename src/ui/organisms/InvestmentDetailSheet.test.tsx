import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type { OhlcCandle } from '@/domain/charts/types';
import type { EvaluatedInvestmentAsset } from '@/domain/investments/types';
import { InvestmentDetailSheet } from './InvestmentDetailSheet';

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

describe('InvestmentDetailSheet', () => {
  it('renders nothing when no asset is selected', () => {
    render(<InvestmentDetailSheet asset={null} onClose={vi.fn()} />);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('shows full detail: price, change, plain-language guidance, market quotes, spread and asset type explanation', () => {
    render(<InvestmentDetailSheet asset={nvda} onClose={vi.fn()} />);

    const dialog = screen.getByRole('dialog', { name: 'NVDA · NVIDIA' });
    expect(dialog).toHaveAttribute('data-placement', 'sheet');

    expect(screen.getByText('18.500,00')).toBeInTheDocument();
    expect(screen.getByText('-2.40%')).toBeInTheDocument();
    expect(screen.getByText('Buen punto')).toBeInTheDocument();
    expect(
      screen.getByText('NVDA retrocedió en el día: puede ser un buen punto de entrada escalonada.'),
    ).toBeInTheDocument();

    expect(screen.getByText('$ 18.480,00')).toBeInTheDocument();
    expect(screen.getByText('$ 18.520,00')).toBeInTheDocument();
    expect(screen.getByText('0.22%')).toBeInTheDocument();
    expect(screen.getByText(/replica una acción del exterior/i)).toBeInTheDocument();
  });

  it('shows dashes for missing bid/ask instead of inventing numbers', () => {
    render(
      <InvestmentDetailSheet
        asset={{
          quote: { ...nvda.quote, bid: null, ask: null },
          evaluation: { ...nvda.evaluation, spreadPct: null },
        }}
        onClose={vi.fn()}
      />,
    );

    expect(screen.getAllByText('--').length).toBe(3);
  });

  it('toggles tracking and opens configuration from inside the detail', async () => {
    const user = userEvent.setup();
    const onToggleTrack = vi.fn();
    const onConfigureTracking = vi.fn();

    render(
      <InvestmentDetailSheet
        asset={nvda}
        isTracked={false}
        onToggleTrack={onToggleTrack}
        onConfigureTracking={onConfigureTracking}
        onClose={vi.fn()}
      />,
    );

    await user.click(screen.getByRole('button', { name: /Configurar seguimiento/i }));
    expect(onConfigureTracking).toHaveBeenCalledWith(nvda);

    await user.click(screen.getByRole('button', { name: /Seguir activo/i }));
    expect(onToggleTrack).toHaveBeenCalledWith('NVDA');
  });

  it('loads historical data via loadHistory and renders the interactive area chart with period switch', async () => {
    const user = userEvent.setup();
    const candles: readonly OhlcCandle[] = [
      {
        timestampMs: Date.UTC(2026, 9, 10),
        dateLabel: '10/10',
        open: 15000,
        high: 15500,
        low: 14800,
        close: 15300,
        volume: 45_000,
      },
      {
        timestampMs: Date.UTC(2026, 11, 1),
        dateLabel: '01/12',
        open: 18000,
        high: 18400,
        low: 17900,
        close: 18300,
        volume: 60_000,
      },
      {
        timestampMs: Date.UTC(2026, 11, 8),
        dateLabel: '08/12',
        open: 18300,
        high: 18900,
        low: 18200,
        close: 18500,
        volume: 70_000,
      },
    ];
    const loadHistory = vi.fn().mockResolvedValue({ ok: true, data: candles });

    render(<InvestmentDetailSheet asset={nvda} loadHistory={loadHistory} onClose={vi.fn()} />);

    await waitFor(() => {
      expect(loadHistory).toHaveBeenCalledWith('CEDEAR', 'NVDA');
    });

    expect(document.querySelector('svg[data-chart="area"]')).toBeInTheDocument();

    // Switch to Velas mode on daily OHLCV candles without extra fetches
    await user.click(screen.getByRole('button', { name: 'Velas' }));
    expect(document.querySelector('svg[data-chart="candlestick"]')).toBeInTheDocument();
    expect(loadHistory).toHaveBeenCalledTimes(1);

    await user.click(screen.getByRole('button', { name: 'Línea' }));
    await user.click(screen.getByRole('button', { name: '3M' }));
    expect(loadHistory).toHaveBeenCalledTimes(1);
    expect(screen.getByText('$ 14.800,00')).toBeInTheDocument();
  });

  it('explains honestly when LECAP has no historical endpoint without calling loadHistory', () => {
    const loadHistory = vi.fn();
    const lecap: EvaluatedInvestmentAsset = {
      quote: { symbol: 'S31E5', kind: 'LECAP', price: 120.8, bid: 120.5, ask: 121, pctChange: 0.2 },
      evaluation: {
        symbol: 'S31E5',
        kind: 'LECAP',
        signal: 'NEUTRAL',
        spreadPct: 0.41,
        plainSummary: 'Movimiento estable en el día.',
      },
    };

    render(<InvestmentDetailSheet asset={lecap} loadHistory={loadHistory} onClose={vi.fn()} />);

    expect(loadHistory).not.toHaveBeenCalled();
    expect(screen.getByText(/solo provee cotización en vivo para LECAP/i)).toBeInTheDocument();
  });
});
