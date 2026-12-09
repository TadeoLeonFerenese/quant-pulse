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

  it('opens detail via a dedicated button and keeps the favorite star as a sibling (no nested buttons)', async () => {
    const user = userEvent.setup();
    const onSelect = vi.fn();
    const onToggleFavorite = vi.fn();

    const { container } = render(
      <InvestmentAssetRow
        asset={nvda}
        isFavorite
        onSelect={onSelect}
        onToggleFavorite={onToggleFavorite}
      />,
    );

    await user.click(screen.getByRole('button', { name: 'Ver detalle de NVDA' }));
    expect(onSelect).toHaveBeenCalledWith(nvda);

    await user.click(screen.getByRole('button', { name: 'Quitar NVDA de favoritas' }));
    expect(onToggleFavorite).toHaveBeenCalledWith('NVDA');
    expect(onSelect).toHaveBeenCalledTimes(1);

    expect(container.querySelector('button button')).toBeNull();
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
