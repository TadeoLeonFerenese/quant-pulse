import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type { MarketAssetQuote } from '@/domain/investments/types';
import { InvestmentTrackingModal } from './InvestmentTrackingModal';

const nvdaQuote: MarketAssetQuote = {
  symbol: 'NVDA',
  kind: 'CEDEAR',
  price: 20_000,
  bid: 19_950,
  ask: 20_050,
  pctChange: 2.1,
};

const al30dQuote: MarketAssetQuote = {
  symbol: 'AL30D',
  kind: 'BONO',
  price: 68,
  bid: 67.8,
  ask: 68.2,
  pctChange: 0.5,
};

describe('InvestmentTrackingModal', () => {
  it('saves ARS position, target, stop-loss, and note with live P&L preview', async () => {
    const user = userEvent.setup();
    const onSave = vi.fn();
    const onClose = vi.fn();

    render(
      <InvestmentTrackingModal
        quote={nvdaQuote}
        existingEntry={null}
        onSave={onSave}
        onClose={onClose}
      />,
    );

    await user.type(screen.getByLabelText(/Precio de entrada \(ARS\)/i), '16000');
    await user.type(screen.getByLabelText(/Cantidad/i), '10');
    await user.type(screen.getByLabelText(/Precio objetivo \(ARS\)/i), '24000');
    await user.type(screen.getByLabelText(/Stop-loss \(ARS\)/i), '15000');
    await user.type(screen.getByLabelText(/Nota opcional/i), 'Core IA');

    expect(screen.getByText('$ 200.000,00')).toBeInTheDocument();
    expect(screen.getByText(/\+\$ 40\.000,00 \(\+25\.00%\)/)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Guardar seguimiento/i }));
    expect(onSave).toHaveBeenCalledWith({
      symbol: 'NVDA',
      entryPrice: 16_000,
      quantity: 10,
      targetPrice: 24_000,
      stopLossPrice: 15_000,
      note: 'Core IA',
    });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('uses USD labels for dollar-quoted bonds (AL30D) and blocks stop-loss >= target', async () => {
    const user = userEvent.setup();
    const onSave = vi.fn();

    render(
      <InvestmentTrackingModal
        quote={al30dQuote}
        existingEntry={null}
        onSave={onSave}
        onClose={vi.fn()}
      />,
    );

    expect(screen.getByLabelText(/Precio de entrada \(USD\)/i)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Usar actual' }));
    expect(screen.getByLabelText(/Precio de entrada \(USD\)/i)).toHaveValue('68');

    await user.type(screen.getByLabelText(/Precio objetivo \(USD\)/i), '60');
    await user.type(screen.getByLabelText(/Stop-loss \(USD\)/i), '65');
    await user.click(screen.getByRole('button', { name: /Guardar seguimiento/i }));

    expect(screen.getByRole('alert')).toHaveTextContent(/menor que el precio objetivo/i);
    expect(onSave).not.toHaveBeenCalled();
  });
});
