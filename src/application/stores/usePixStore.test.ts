import { beforeEach, describe, expect, it } from 'vitest';
import type { PixProviderQuote } from '@/domain/pix/types';
import { selectPixEvaluation, usePixStore } from './usePixStore';

const providers: readonly PixProviderQuote[] = [
  {
    slug: 'fiwind',
    displayName: 'Fiwind',
    isPix: true,
    brlArs: 215.4,
    brlUsd: null,
    brlUsdt: 0.194,
    url: 'https://fiwind.io',
    logoUrl: null,
  },
  {
    slug: 'belo',
    displayName: 'Belo',
    isPix: true,
    brlArs: 218.0,
    brlUsd: null,
    brlUsdt: 0.187,
    url: 'https://belo.app',
    logoUrl: null,
  },
];

describe('usePixStore', () => {
  beforeEach(() => {
    usePixStore.getState().reset();
  });

  it('defaults to ARS currency with empty providers and updates cleanly', () => {
    expect(usePixStore.getState().currency).toBe('ARS');
    expect(usePixStore.getState().providers).toEqual([]);

    usePixStore.getState().setProviders(providers);
    expect(usePixStore.getState().providers).toHaveLength(2);

    const arsEval = selectPixEvaluation(usePixStore.getState(), true);
    expect(arsEval.signal).toBe('BEST_RATE');
    expect(arsEval.headline).toBe('Más barato hoy: Fiwind');

    usePixStore.getState().setCurrency('USDT');
    const usdtEval = selectPixEvaluation(usePixStore.getState(), true);
    expect(usdtEval.signal).toBe('BEST_RATE');
    expect(usdtEval.headline).toBe('Más barato hoy: Belo');
  });

  it('enforces fail-closed BLOCKED in selectPixEvaluation when integrity gate is false', () => {
    usePixStore.getState().setProviders(providers);
    const blocked = selectPixEvaluation(usePixStore.getState(), false);

    expect(blocked.signal).toBe('BLOCKED');
    expect(blocked.canRecommend).toBe(false);
  });
});
