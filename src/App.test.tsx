import { render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useCryptoStore } from '@/application/stores/useCryptoStore';
import { useIntegrityStore } from '@/application/stores/useIntegrityStore';
import { useMacroStore } from '@/application/stores/useMacroStore';
import { usePixStore } from '@/application/stores/usePixStore';
import { App } from './App';

describe('App root shell', () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    useIntegrityStore.getState().reset();
    useMacroStore.getState().reset();
    useCryptoStore.getState().reset();
    usePixStore.getState().reset();
    globalThis.fetch = vi.fn<typeof fetch>(() => Promise.reject(new TypeError('Offline test')));
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it('renders mobile-first dashboard shell without console errors, clipping classes, or emojis', () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined);

    const { container } = render(<App />);

    expect(screen.getByRole('heading', { name: 'Quant-Pulse' })).toBeInTheDocument();
    expect(screen.getByRole('status')).toBeInTheDocument();
    expect(screen.getByRole('tablist')).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Semáforos' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('tab', { name: 'PIX' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Simulador' })).toBeInTheDocument();
    expect(container.innerHTML).not.toContain('w-screen');
    expect(container.innerHTML).not.toContain('100vw');
    expect(container.innerHTML).not.toContain('backdrop-blur-xl');
    expect(container.textContent).not.toMatch(/[\u{1F300}-\u{1FAFF}]/u);
    expect(errorSpy).not.toHaveBeenCalled();

    errorSpy.mockRestore();
  });
});
