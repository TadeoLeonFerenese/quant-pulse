import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { CryptoTrackingModal } from './CryptoTrackingModal';

describe('CryptoTrackingModal', () => {
  it('saves valid entry price, quantity, target, stop-loss, and note while previewing live P&L', async () => {
    const user = userEvent.setup();
    const onSave = vi.fn();
    const onClose = vi.fn();

    render(
      <CryptoTrackingModal
        symbol="ADA"
        currentPrice={0.7}
        existingEntry={null}
        onSave={onSave}
        onClose={onClose}
      />,
    );

    await user.type(screen.getByLabelText(/Precio de entrada/i), '0.5');
    await user.type(screen.getByLabelText(/Cantidad/i), '1000');
    await user.type(screen.getByLabelText(/Precio objetivo/i), '1.0');
    await user.type(screen.getByLabelText(/Stop-loss/i), '0.4');
    await user.type(screen.getByLabelText(/Nota opcional/i), 'Hold 2026');

    // Live P&L preview renders
    expect(screen.getByText('$700.00')).toBeInTheDocument();
    expect(screen.getByText(/\+\$200\.00 \(\+40\.00%\)/)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Guardar seguimiento/i }));

    expect(onSave).toHaveBeenCalledWith({
      symbol: 'ADA',
      entryPrice: 0.5,
      quantity: 1_000,
      targetPrice: 1.0,
      stopLossPrice: 0.4,
      note: 'Hold 2026',
    });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('rejects stop-loss >= target price and lets user fill entry price with Usar actual', async () => {
    const user = userEvent.setup();
    const onSave = vi.fn();

    render(
      <CryptoTrackingModal
        symbol="BTC"
        currentPrice={60_000}
        existingEntry={null}
        onSave={onSave}
        onClose={vi.fn()}
      />,
    );

    await user.click(screen.getByRole('button', { name: 'Usar actual' }));
    expect(screen.getByLabelText(/Precio de entrada/i)).toHaveValue('60000');

    await user.type(screen.getByLabelText(/Precio objetivo/i), '55000');
    await user.type(screen.getByLabelText(/Stop-loss/i), '58000');
    await user.click(screen.getByRole('button', { name: /Guardar seguimiento/i }));

    expect(screen.getByRole('alert')).toHaveTextContent(/menor que el precio objetivo/i);
    expect(onSave).not.toHaveBeenCalled();
  });

  it('supports removing an existing tracked entry', async () => {
    const user = userEvent.setup();
    const onRemove = vi.fn();
    const onClose = vi.fn();

    render(
      <CryptoTrackingModal
        symbol="ADA"
        currentPrice={0.7}
        existingEntry={{ symbol: 'ADA', entryPrice: 0.5, updatedAtMs: 1_000 }}
        onSave={vi.fn()}
        onRemove={onRemove}
        onClose={onClose}
      />,
    );

    await user.click(screen.getByRole('button', { name: /Quitar de seguimiento/i }));
    expect(onRemove).toHaveBeenCalledWith('ADA');
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
