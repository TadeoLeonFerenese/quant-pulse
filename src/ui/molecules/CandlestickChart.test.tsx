import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type { OhlcCandle } from '@/domain/charts/types';
import { CandlestickChart } from './CandlestickChart';

const sampleCandles: readonly OhlcCandle[] = [
  {
    timestampMs: Date.UTC(2026, 11, 1),
    dateLabel: '01/12',
    open: 90_000,
    high: 92_000,
    low: 89_000,
    close: 91_500,
    volume: 12_000,
  },
  {
    timestampMs: Date.UTC(2026, 11, 2),
    dateLabel: '02/12',
    open: 91_500,
    high: 91_800,
    low: 88_500,
    close: 89_200,
    volume: 15_500,
  },
  {
    timestampMs: Date.UTC(2026, 11, 3),
    dateLabel: '03/12',
    open: 89_200,
    high: 93_000,
    low: 89_000,
    close: 92_400,
    volume: 18_200,
  },
];

describe('CandlestickChart', () => {
  it('renders bullish and bearish Japanese candlesticks, OHLCV readout bar, and timeframe toggles', async () => {
    const user = userEvent.setup();
    const onSelectInterval = vi.fn();

    const { container } = render(
      <CandlestickChart
        candles={sampleCandles}
        interval="1d"
        formatPrice={(v) => `$${v.toFixed(0)}`}
        onSelectInterval={onSelectInterval}
      />,
    );

    const svg = container.querySelector('svg[data-chart="candlestick"]');
    expect(svg).toBeInTheDocument();
    expect(container.querySelectorAll('[data-candle-dir="bull"]')).toHaveLength(2);
    expect(container.querySelectorAll('[data-candle-dir="bear"]')).toHaveLength(1);

    // Latest candle OHLCV bar is visible immediately
    expect(screen.getByText('O')).toBeInTheDocument();
    expect(screen.getByText('H')).toBeInTheDocument();
    expect(screen.getByText('L')).toBeInTheDocument();
    expect(screen.getByText('C')).toBeInTheDocument();
    expect(screen.getByText('$89200')).toBeInTheDocument();
    expect(screen.getByText('$93000')).toBeInTheDocument();

    // Timeframe switching triggers callback
    await user.click(screen.getByRole('button', { name: '4H' }));
    expect(onSelectInterval).toHaveBeenCalledWith('4h');

    // Interactive crosshair activates on pointer move and clears on leave
    if (svg !== null) {
      fireEvent.pointerMove(svg, { clientX: 10 });
      expect(container.querySelector('[data-crosshair="active"]')).toBeInTheDocument();
      fireEvent.pointerLeave(svg);
      expect(container.querySelector('[data-crosshair="active"]')).not.toBeInTheDocument();
    }
  });

  it('shows loading and empty states cleanly when candles are unavailable', () => {
    const { container, rerender } = render(
      <CandlestickChart
        candles={[]}
        interval="4h"
        isLoading
        formatPrice={(v) => String(v)}
        onSelectInterval={vi.fn()}
      />,
    );

    expect(screen.getByText(/Cargando velas/i)).toBeInTheDocument();
    expect(container.querySelector('svg[data-chart="candlestick"]')).not.toBeInTheDocument();

    rerender(
      <CandlestickChart
        candles={[]}
        interval="4h"
        isLoading={false}
        emptyMessage="Sin velas verificadas para esta temporalidad."
        formatPrice={(v) => String(v)}
      />,
    );

    expect(screen.getByText('Sin velas verificadas para esta temporalidad.')).toBeInTheDocument();
  });

  it('switches cleanly between Velas and Línea/Área modes reusing the same OHLCV candles and crosshair', async () => {
    const user = userEvent.setup();
    const onSelectMode = vi.fn();

    const { container } = render(
      <CandlestickChart
        candles={sampleCandles}
        interval="1d"
        formatPrice={(v) => `$${v.toFixed(0)}`}
        onSelectMode={onSelectMode}
        onSelectInterval={vi.fn()}
      />,
    );

    const velasBtn = screen.getByRole('button', { name: 'Velas' });
    const lineaBtn = screen.getByRole('button', { name: 'Línea' });
    expect(velasBtn).toHaveAttribute('aria-pressed', 'true');
    expect(lineaBtn).toHaveAttribute('aria-pressed', 'false');

    await user.click(lineaBtn);
    expect(onSelectMode).toHaveBeenCalledWith('line');
    expect(lineaBtn).toHaveAttribute('aria-pressed', 'true');
    expect(velasBtn).toHaveAttribute('aria-pressed', 'false');

    const lineSvg = container.querySelector('svg[data-chart="line"]');
    expect(lineSvg).toBeInTheDocument();
    expect(container.querySelector('[data-series="line-area"]')).toBeInTheDocument();
    expect(container.querySelectorAll('[data-candle-dir]')).toHaveLength(0);

    // Crosshair + focus dot work in Línea mode
    if (lineSvg !== null) {
      fireEvent.pointerMove(lineSvg, { clientX: 120 });
      expect(container.querySelector('[data-crosshair="active"] circle')).toBeInTheDocument();
      fireEvent.pointerLeave(lineSvg);
      expect(container.querySelector('[data-crosshair="active"]')).not.toBeInTheDocument();
    }

    // Switch back to Velas
    await user.click(velasBtn);
    expect(container.querySelector('svg[data-chart="candlestick"]')).toBeInTheDocument();
    expect(container.querySelectorAll('[data-candle-dir]')).toHaveLength(3);
  });
});
