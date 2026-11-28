import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { WatchlistModal } from './WatchlistModal';

describe('WatchlistModal', () => {
  it('adds normalized symbol, rejects invalid/duplicate symbols, removes symbols with semantic buttons, and closes via mousedown or Escape', async () => {
    const user = userEvent.setup();
    const onAddSymbol = vi.fn();
    const onRemoveSymbol = vi.fn();
    const onClose = vi.fn();

    render(
      <WatchlistModal
        isOpen
        watchlist={['BTC', 'ETH', 'ADA']}
        onAddSymbol={onAddSymbol}
        onRemoveSymbol={onRemoveSymbol}
        onClose={onClose}
      />,
    );

    const dialog = screen.getByRole('dialog', { name: 'Gestionar Watchlist' });
    expect(dialog.className).toContain('w-full');
    expect(dialog.className).toContain('max-w-md');

    const addBtn = screen.getByRole('button', { name: 'Agregar' });
    expect(addBtn.className).toContain('bg-emerald-600');

    const input = screen.getByLabelText(/Símbolo/i);

    // Reject duplicate
    await user.type(input, 'ada');
    await user.click(addBtn);
    expect(onAddSymbol).not.toHaveBeenCalled();
    expect(screen.getByText(/ya está en la watchlist/i)).toBeInTheDocument();

    // Reject invalid characters
    await user.clear(input);
    await user.type(input, 'a!');
    await user.click(addBtn);
    expect(onAddSymbol).not.toHaveBeenCalled();
    expect(screen.getByText(/símbolo válido/i)).toBeInTheDocument();

    // Accept valid normalized symbol
    await user.clear(input);
    await user.type(input, ' avax ');
    await user.click(addBtn);
    expect(onAddSymbol).toHaveBeenCalledWith('AVAX');

    // Remove symbol with semantic danger button
    const removeAda = screen.getByRole('button', { name: 'Quitar ADA' });
    expect(removeAda.className).toContain('bg-rose-600');
    await user.click(removeAda);
    expect(onRemoveSymbol).toHaveBeenCalledWith('ADA');

    // Close via outside mousedown and Escape
    fireEvent.mouseDown(screen.getByTestId('modal-backdrop'));
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(2);
  });
});
