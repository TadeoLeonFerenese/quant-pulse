import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ModalDialog } from './ModalDialog';

describe('ModalDialog', () => {
  it('renders nothing when closed', () => {
    render(
      <ModalDialog isOpen={false} title="Gestionar Watchlist" onClose={vi.fn()}>
        <p>Contenido</p>
      </ModalDialog>,
    );

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('renders accessible dialog with w-full max-w-md and zero clipping/GPU-thrashing classes', () => {
    const { container } = render(
      <ModalDialog isOpen title="Gestionar Watchlist" onClose={vi.fn()}>
        <p>Contenido interno</p>
      </ModalDialog>,
    );

    const dialog = screen.getByRole('dialog', { name: 'Gestionar Watchlist' });
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(dialog.className).toContain('w-full');
    expect(dialog.className).toContain('max-w-md');
    expect(container.innerHTML).not.toContain('w-screen');
    expect(container.innerHTML).not.toContain('100vw');
    expect(container.innerHTML).not.toContain('backdrop-blur-xl');
  });

  it('supports a mobile bottom-sheet placement that centers again from sm breakpoint', () => {
    const { container } = render(
      <ModalDialog isOpen title="BTC · Bitcoin" placement="sheet" onClose={vi.fn()}>
        <p>Detalle</p>
      </ModalDialog>,
    );

    const backdrop = screen.getByTestId('modal-backdrop');
    expect(backdrop.className).toContain('items-end');
    expect(backdrop.className).toContain('sm:items-center');

    const dialog = screen.getByRole('dialog', { name: 'BTC · Bitcoin' });
    expect(dialog).toHaveAttribute('data-placement', 'sheet');
    expect(dialog.className).toContain('rounded-t-2xl');
    expect(dialog.className).toContain('w-full');
    expect(dialog.className).toContain('max-w-md');
    expect(container.querySelector('[data-sheet-handle]')).toBeInTheDocument();
    expect(container.innerHTML).not.toContain('w-screen');
  });

  it('closes on outside mousedown and Escape key while preserving inside mousedown', () => {
    const onClose = vi.fn();

    render(
      <ModalDialog isOpen title="Gestionar Watchlist" onClose={onClose}>
        <button type="button">Dentro del modal</button>
      </ModalDialog>,
    );

    // Click inside dialog panel -> MUST NOT close
    fireEvent.mouseDown(screen.getByRole('button', { name: 'Dentro del modal' }));
    expect(onClose).not.toHaveBeenCalled();

    // Click outside dialog panel (overlay/document) -> MUST close
    const backdrop = screen.getByTestId('modal-backdrop');
    fireEvent.mouseDown(backdrop);
    expect(onClose).toHaveBeenCalledTimes(1);

    // Press Escape -> MUST close
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(2);
  });
});
