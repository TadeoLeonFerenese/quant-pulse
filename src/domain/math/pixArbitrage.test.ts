import { describe, expect, it } from 'vitest';
import { rankPixProviders, type PixProviderRateInput } from './pixArbitrage';

const makeProvider = (
  overrides: Partial<PixProviderRateInput> & Pick<PixProviderRateInput, 'slug' | 'displayName'>,
): PixProviderRateInput => ({
  isPix: true,
  brlArs: null,
  brlUsd: null,
  brlUsdt: null,
  url: `https://${overrides.slug}.example`,
  ...overrides,
});

describe('rankPixProviders', () => {
  it('ranks valid isPix ARS providers ascending, filters out non-PIX and invalid rates, and computes savings', () => {
    const providers: readonly PixProviderRateInput[] = [
      makeProvider({ slug: 'lemon', displayName: 'Lemon', brlArs: 222.0, brlUsdt: 0.195 }),
      makeProvider({ slug: 'fiwind', displayName: 'Fiwind', brlArs: 215.4, brlUsdt: 0.188 }),
      makeProvider({ slug: 'belo', displayName: 'Belo', brlArs: 218.0, brlUsdt: 0.191 }),
      makeProvider({ slug: 'ignored', displayName: 'No PIX', isPix: false, brlArs: 190.0 }),
      makeProvider({ slug: 'null-rate', displayName: 'Null Rate', brlArs: null }),
      makeProvider({ slug: 'zero-rate', displayName: 'Zero Rate', brlArs: 0 }),
      makeProvider({ slug: 'neg-rate', displayName: 'Negative Rate', brlArs: -10 }),
      makeProvider({ slug: 'nan-rate', displayName: 'NaN Rate', brlArs: Number.NaN }),
      makeProvider({
        slug: 'inf-rate',
        displayName: 'Infinity Rate',
        brlArs: Number.POSITIVE_INFINITY,
      }),
    ];

    const result = rankPixProviders(providers, 'ARS');

    expect(result.status).toBe('READY');
    if (result.status !== 'READY') return;

    expect(result.currency).toBe('ARS');
    expect(result.ranked.map((p) => p.slug)).toEqual(['fiwind', 'belo', 'lemon']);
    expect(result.ranked.map((p) => p.rank)).toEqual([1, 2, 3]);
    expect(result.cheapest).toEqual({
      slug: 'fiwind',
      displayName: 'Fiwind',
      rate: 215.4,
      rank: 1,
      diffFromCheapestPct: 0,
      url: 'https://fiwind.example',
    });
    expect(result.mostExpensive.slug).toBe('lemon');
    expect(result.mostExpensive.rate).toBe(222.0);
    expect(result.mostExpensive.diffFromCheapestPct).toBeCloseTo((222.0 - 215.4) / 215.4, 10);

    const expectedAvg = (215.4 + 218.0 + 222.0) / 3;
    expect(result.averageRate).toBeCloseTo(expectedAvg, 10);
    expect(result.savingsVsAveragePct).toBeCloseTo((expectedAvg - 215.4) / expectedAvg, 10);
    expect(result.savingsVsWorstPct).toBeCloseTo((222.0 - 215.4) / 222.0, 10);
  });

  it('ranks valid USDT providers and applies deterministic alphabetical slug tie-breaking', () => {
    const providers: readonly PixProviderRateInput[] = [
      makeProvider({ slug: 'belo', displayName: 'Belo', brlArs: 215.0, brlUsdt: 0.19 }),
      makeProvider({
        slug: 'astropay',
        displayName: 'AstroPay',
        brlArs: 215.0,
        brlUsdt: 0.19,
        url: null,
      }),
      makeProvider({ slug: 'cocospay', displayName: 'Cocos', brlArs: 216.0, brlUsdt: 0.195 }),
    ];

    const arsTie = rankPixProviders(providers, 'ARS');
    expect(arsTie.status).toBe('READY');
    if (arsTie.status === 'READY') {
      expect(arsTie.cheapest.slug).toBe('astropay');
      expect(arsTie.cheapest.url).toBeNull();
      expect(arsTie.ranked.map((p) => p.slug)).toEqual(['astropay', 'belo', 'cocospay']);
      expect(arsTie.ranked[1]?.diffFromCheapestPct).toBe(0);
    }

    const usdtTie = rankPixProviders(providers, 'USDT');
    expect(usdtTie.status).toBe('READY');
    if (usdtTie.status === 'READY') {
      expect(usdtTie.currency).toBe('USDT');
      expect(usdtTie.cheapest.slug).toBe('astropay');
      expect(usdtTie.cheapest.rate).toBe(0.19);
      expect(usdtTie.mostExpensive.slug).toBe('cocospay');
    }
  });

  it('handles a single valid provider with 0% savings and diffFromCheapestPct', () => {
    const providers: readonly PixProviderRateInput[] = [
      makeProvider({ slug: 'fiwind', displayName: 'Fiwind', brlArs: 215.0 }),
    ];

    const result = rankPixProviders(providers, 'ARS');
    expect(result).toEqual({
      status: 'READY',
      currency: 'ARS',
      cheapest: {
        slug: 'fiwind',
        displayName: 'Fiwind',
        rate: 215.0,
        rank: 1,
        diffFromCheapestPct: 0,
        url: 'https://fiwind.example',
      },
      mostExpensive: {
        slug: 'fiwind',
        displayName: 'Fiwind',
        rate: 215.0,
        rank: 1,
        diffFromCheapestPct: 0,
        url: 'https://fiwind.example',
      },
      averageRate: 215.0,
      savingsVsAveragePct: 0,
      savingsVsWorstPct: 0,
      ranked: [
        {
          slug: 'fiwind',
          displayName: 'Fiwind',
          rate: 215.0,
          rank: 1,
          diffFromCheapestPct: 0,
          url: 'https://fiwind.example',
        },
      ],
    });
  });

  it('returns NO_QUOTES when provider list is empty or no valid positive finite quotes exist for currency', () => {
    expect(rankPixProviders([], 'ARS')).toEqual({ status: 'NO_QUOTES', currency: 'ARS' });

    const invalidOnly: readonly PixProviderRateInput[] = [
      makeProvider({ slug: 'only-ars', displayName: 'Only ARS', brlArs: 215.0, brlUsdt: null }),
      makeProvider({ slug: 'non-pix', displayName: 'Non PIX', isPix: false, brlUsdt: 0.18 }),
      makeProvider({ slug: 'bad-usdt', displayName: 'Bad USDT', brlUsdt: -0.2 }),
    ];

    expect(rankPixProviders(invalidOnly, 'USDT')).toEqual({
      status: 'NO_QUOTES',
      currency: 'USDT',
    });
  });

  it('ranks valid USD providers (e.g. ARQ, Binance, Takenos) ascending and computes savings', () => {
    const usdProviders: readonly PixProviderRateInput[] = [
      makeProvider({ slug: 'takenos', displayName: 'Takenos', brlUsd: 0.1859 }),
      makeProvider({ slug: 'arq', displayName: 'Arq', brlUsd: 0.1816 }),
      makeProvider({ slug: 'binance', displayName: 'Binance', brlUsd: 0.1828 }),
      makeProvider({ slug: 'only-ars', displayName: 'Only ARS', brlArs: 320.0, brlUsd: null }),
    ];

    const result = rankPixProviders(usdProviders, 'USD');
    expect(result.status).toBe('READY');
    if (result.status !== 'READY') return;

    expect(result.currency).toBe('USD');
    expect(result.ranked.map((p) => p.slug)).toEqual(['arq', 'binance', 'takenos']);
    expect(result.cheapest.slug).toBe('arq');
    expect(result.mostExpensive.slug).toBe('takenos');
  });
});
