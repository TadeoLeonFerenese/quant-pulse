import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { evaluatePixSignal } from '@/application/pix/evaluatePixSignal';
import type { PixProviderQuote } from '@/domain/pix/types';
import { PixBestRateCard } from './PixBestRateCard';

const sixProviders: readonly PixProviderQuote[] = [
  {
    slug: 'fiwind',
    displayName: 'Fiwind',
    isPix: true,
    brlArs: 215.4,
    brlUsd: null,
    brlUsdt: 0.188,
    url: 'https://fiwind.io',
    logoUrl: null,
  },
  {
    slug: 'belo',
    displayName: 'Belo',
    isPix: true,
    brlArs: 217.0,
    brlUsd: null,
    brlUsdt: 0.19,
    url: 'https://belo.app',
    logoUrl: null,
  },
  {
    slug: 'lemon',
    displayName: 'Lemon',
    isPix: true,
    brlArs: 218.5,
    brlUsd: 0.186,
    brlUsdt: 0.191,
    url: 'https://lemon.me',
    logoUrl: null,
  },
  {
    slug: 'astropay',
    displayName: 'AstroPay',
    isPix: true,
    brlArs: 220.0,
    brlUsd: 0.1853,
    brlUsdt: 0.193,
    url: null,
    logoUrl: null,
  },
  {
    slug: 'takenos',
    displayName: 'Takenos',
    isPix: true,
    brlArs: 221.5,
    brlUsd: 0.1815,
    brlUsdt: 0.195,
    url: 'https://takenos.com',
    logoUrl: null,
  },
  {
    slug: 'cocos',
    displayName: 'Cocos',
    isPix: true,
    brlArs: 223.0,
    brlUsd: 0.193,
    brlUsdt: 0.197,
    url: 'https://cocos.capital',
    logoUrl: null,
  },
];

function stubMatchMedia(isDesktop: boolean) {
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    configurable: true,
    value: vi.fn().mockImplementation((query: string) => ({
      matches: isDesktop,
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })),
  });
}

describe('PixBestRateCard', () => {
  const originalDescriptor = Object.getOwnPropertyDescriptor(window, 'matchMedia');

  afterEach(() => {
    if (originalDescriptor !== undefined) {
      Object.defineProperty(window, 'matchMedia', originalDescriptor);
    } else {
      Reflect.deleteProperty(window, 'matchMedia');
    }
  });

  it('renders cheapest wallet, provider count, adaptive 3/10 pagination, ARS/USD/USDT toggle, and safe https:// links', async () => {
    stubMatchMedia(false);
    const user = userEvent.setup();
    const onChangeCurrency = vi.fn();

    const evalArs = evaluatePixSignal({
      providers: sixProviders,
      currency: 'ARS',
      canRecommend: true,
    });

    const { container, rerender } = render(
      <PixBestRateCard evaluation={evalArs} onChangeCurrency={onChangeCurrency} />,
    );

    expect(container.querySelector('section')?.className).toContain('h-fit');
    expect(screen.getByText('Más barato hoy: Fiwind')).toBeInTheDocument();
    expect(screen.getByText('6 billeteras')).toBeInTheDocument();
    expect(screen.getByText(/vs promedio/i)).toBeInTheDocument();

    // Mobile caps at 3 items initially and displays remaining count
    expect(container.querySelectorAll('[data-provider]')).toHaveLength(3);
    const expandBtn = screen.getByRole('button', { name: 'Ver más (3)' });
    expect(expandBtn).toHaveAttribute('aria-expanded', 'false');

    // Every rendered external link uses strict https:// + target="_blank" + rel="noopener noreferrer"
    const links = container.querySelectorAll('a[target="_blank"]');
    expect(links.length).toBeGreaterThan(0);
    links.forEach((link) => {
      expect(link.getAttribute('href')?.startsWith('https://')).toBe(true);
      expect(link.getAttribute('rel')).toBe('noopener noreferrer');
    });

    await user.click(expandBtn);
    expect(container.querySelectorAll('[data-provider]')).toHaveLength(6);
    expect(screen.getByRole('button', { name: 'Ver menos' })).toHaveAttribute(
      'aria-expanded',
      'true',
    );

    // Switch currency to USD and USDT
    const usdBtn = screen.getByRole('button', { name: 'USD' });
    expect(usdBtn.className).toContain('h-9');
    await user.click(usdBtn);
    expect(onChangeCurrency).toHaveBeenCalledWith('USD');

    const usdtBtn = screen.getByRole('button', { name: 'USDT' });
    expect(usdtBtn.className).toContain('h-9');
    await user.click(usdtBtn);
    expect(onChangeCurrency).toHaveBeenCalledWith('USDT');

    // Render USD ranking -> Takenos leads
    const evalUsd = evaluatePixSignal({
      providers: sixProviders,
      currency: 'USD',
      canRecommend: true,
    });
    rerender(<PixBestRateCard evaluation={evalUsd} onChangeCurrency={onChangeCurrency} />);
    expect(screen.getByText('Más barato hoy: Takenos')).toBeInTheDocument();

    // Desktop shows all 6 immediately (<= 10)
    stubMatchMedia(true);
    rerender(<PixBestRateCard evaluation={evalArs} onChangeCurrency={onChangeCurrency} />);
    expect(container.querySelectorAll('[data-provider]')).toHaveLength(6);
    expect(screen.queryByRole('button', { name: /Ver más/i })).not.toBeInTheDocument();
  });

  it('renders NO_DATA empty state and strict fail-closed BLOCKED state without active cheapest recommendation', () => {
    stubMatchMedia(false);

    const noDataEval = evaluatePixSignal({
      providers: [],
      currency: 'USDT',
      canRecommend: true,
    });

    const { rerender } = render(
      <PixBestRateCard evaluation={noDataEval} onChangeCurrency={vi.fn()} />,
    );
    expect(screen.getByText(/Sin cotizaciones PIX disponibles para USDT/i)).toBeInTheDocument();

    const blockedEval = evaluatePixSignal({
      providers: sixProviders,
      currency: 'ARS',
      canRecommend: false,
    });

    rerender(<PixBestRateCard evaluation={blockedEval} onChangeCurrency={vi.fn()} />);
    expect(screen.getByText('Bloqueado por integridad')).toBeInTheDocument();
    expect(screen.queryByText(/Más barato hoy/i)).not.toBeInTheDocument();
  });
});
