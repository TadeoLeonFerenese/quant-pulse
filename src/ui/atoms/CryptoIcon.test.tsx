import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { CryptoIcon, getCryptoMeta } from './CryptoIcon';

describe('CryptoIcon', () => {
  it('renders dedicated vector SVG icons for default watchlist assets including ADA without Unicode emojis', () => {
    const symbols = ['BTC', 'ETH', 'ADA', 'SOL', 'BNB', 'XRP', 'LINK'];

    for (const symbol of symbols) {
      const { container } = render(<CryptoIcon symbol={symbol} />);
      const wrapper = container.querySelector(`[data-crypto-icon="${symbol}"]`);
      expect(wrapper).toBeInTheDocument();
      expect(wrapper?.querySelector('svg')).toBeInTheDocument();
      expect(container.textContent).not.toMatch(/[\u{1F300}-\u{1FAFF}]/u);
    }
  });

  it('normalizes lowercase symbols and exposes human-readable asset metadata', () => {
    expect(getCryptoMeta('ada')).toEqual({ name: 'Cardano', accent: '#3B82F6' });
    expect(getCryptoMeta('btc')).toEqual({ name: 'Bitcoin', accent: '#F7931A' });

    const { container } = render(<CryptoIcon symbol=" eth " size="sm" />);
    const wrapper = container.querySelector('[data-crypto-icon="ETH"]');
    expect(wrapper).toBeInTheDocument();
    expect(wrapper?.className).toContain('h-6');
  });

  it('renders a deterministic monogram fallback for unknown custom Binance symbols', () => {
    const { container } = render(<CryptoIcon symbol="CUSTOM9" />);
    const wrapper = container.querySelector('[data-crypto-icon="CUSTOM9"]');
    expect(wrapper).toBeInTheDocument();
    expect(wrapper?.textContent).toBe('CUS');
    expect(getCryptoMeta('CUSTOM9').name).toBe('CUSTOM9');
  });
});
