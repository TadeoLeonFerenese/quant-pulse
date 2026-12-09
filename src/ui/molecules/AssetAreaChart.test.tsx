import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type { OhlcCandle } from '@/domain/charts/types';
import { AssetAreaChart } from './AssetAreaChart';

const sampleCandles: readonly OhlcCandle[] = [
  {
    timestampMs: Date.UTC(2026, 11, 1),
    dateLabel: '01/12',
    open: 18000,
    high: 18200,
    low: 17900,
    close: 18100,
    volume: 50_000,
  },
  {
    timestampMs: Date.UTC(2026, 11, 2),
    dateLabel: '02/12',
    open: 18100,
    high: 18600,
    low: 18050,
    close: 18500,
    volume: 75_000,
  },
  {
    timestampMs: Date.UTC(2026, 11, 3),
    dateLabel: '03/12',
    open: 18500,
    high: 18900,
    low: 18400,
    close: 18800,
    volume: 90_000,
  },
];

describe('AssetAreaChart', () => {
  it('renders interactive area chart, period range stats, right-axis price tags, and switches periods', async () => {
    const user = userEvent.setup();
    const onSelectPeriod = vi.fn();

    const { container } = render(
      <AssetAreaChart
        candles={sampleCandles}
        period="1M"
        formatPrice={(v) => `$${v.toFixed(0)}`}
        onSelectPeriod={onSelectPeriod}
      />,
    );

    const svg = container.querySelector('svg[data-chart="area"]');
    expect(svg).toBeInTheDocument();
    expect(screen.getByText('Máx')).toBeInTheDocument();
    expect(screen.getByText('Mín')).toBeInTheDocument();
    expect(screen.getByText('$18900')).toBeInTheDocument();
    expect(screen.getByText('$17900')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: '3M' }));
    expect(onSelectPeriod).toHaveBeenCalledWith('3M');

    // Pointer scrub activates crosshair inspection and resets cleanly on leave
    if (svg !== null) {
      fireEvent.pointerMove(svg, { clientX: 20 });
      expect(container.querySelector('[data-crosshair="active"]')).toBeInTheDocument();
      fireEvent.pointerLeave(svg);
      expect(container.querySelector('[data-crosshair="active"]')).not.toBeInTheDocument();
    }
  });

  it('shows clean loading and unavailable states without faking a chart', () => {
    const { container, rerender } = render(
      <AssetAreaChart
        candles={[]}
        period="1M"
        isLoading
        formatPrice={(v) => String(v)}
        onSelectPeriod={vi.fn()}
      />,
    );

    expect(screen.getByText(/Cargando historial/i)).toBeInTheDocument();
    expect(container.querySelector('svg[data-chart="area"]')).not.toBeInTheDocument();

    rerender(
      <AssetAreaChart
        candles={[]}
        period="1M"
        isLoading={false}
        emptyMessage="Histórico no disponible para LECAP."
        formatPrice={(v) => String(v)}
        onSelectPeriod={vi.fn()}
      />,
    );

    expect(screen.getByText('Histórico no disponible para LECAP.')).toBeInTheDocument();
  });
});
