import { describe, expect, it } from 'vitest';
import type { PixProviderQuote } from '@/domain/pix/types';
import { evaluatePixSignal } from './evaluatePixSignal';

const sampleProviders: readonly PixProviderQuote[] = [
  {
    slug: 'belo',
    displayName: 'Belo',
    isPix: true,
    brlArs: 218.0,
    brlUsd: null,
    brlUsdt: 0.191,
    url: 'https://belo.app',
    logoUrl: null,
  },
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
];

describe('evaluatePixSignal', () => {
  it('returns BEST_RATE with cheapest provider headline when Core 3 allows recommendations', () => {
    const result = evaluatePixSignal({
      providers: sampleProviders,
      currency: 'ARS',
      canRecommend: true,
    });

    expect(result.signal).toBe('BEST_RATE');
    expect(result.canRecommend).toBe(true);
    expect(result.currency).toBe('ARS');
    expect(result.headline).toBe('Más barato hoy: Fiwind');
    expect(result.ranking.status).toBe('READY');
    if (result.ranking.status === 'READY') {
      expect(result.ranking.cheapest.slug).toBe('fiwind');
    }
  });

  it('returns NO_DATA when no valid quotes exist for the selected currency', () => {
    const result = evaluatePixSignal({
      providers: [],
      currency: 'USDT',
      canRecommend: true,
    });

    expect(result.signal).toBe('NO_DATA');
    expect(result.canRecommend).toBe(false);
    expect(result.currency).toBe('USDT');
    expect(result.ranking).toEqual({ status: 'NO_QUOTES', currency: 'USDT' });
  });

  it('forces BLOCKED fail-closed when canRecommend is false regardless of cached providers', () => {
    const result = evaluatePixSignal({
      providers: sampleProviders,
      currency: 'ARS',
      canRecommend: false,
    });

    expect(result.signal).toBe('BLOCKED');
    expect(result.canRecommend).toBe(false);
    expect(result.headline).not.toContain('Más barato hoy');
    expect(result.headline.toLowerCase()).toContain('bloquead');
  });
});
