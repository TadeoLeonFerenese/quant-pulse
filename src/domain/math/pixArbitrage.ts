export type PixQuoteCurrency = 'ARS' | 'USD' | 'USDT';

export interface PixProviderRateInput {
  readonly slug: string;
  readonly displayName: string;
  readonly isPix: boolean;
  readonly brlArs: number | null;
  readonly brlUsd: number | null;
  readonly brlUsdt: number | null;
  readonly url: string | null;
}

export interface RankedPixProvider {
  readonly slug: string;
  readonly displayName: string;
  readonly rate: number;
  readonly rank: number;
  readonly diffFromCheapestPct: number;
  readonly url: string | null;
}

export type PixRankingResult =
  | { readonly status: 'NO_QUOTES'; readonly currency: PixQuoteCurrency }
  | {
      readonly status: 'READY';
      readonly currency: PixQuoteCurrency;
      readonly cheapest: RankedPixProvider;
      readonly mostExpensive: RankedPixProvider;
      readonly averageRate: number;
      readonly savingsVsAveragePct: number;
      readonly savingsVsWorstPct: number;
      readonly ranked: readonly RankedPixProvider[];
    };

interface ValidPixEntry {
  readonly slug: string;
  readonly displayName: string;
  readonly rate: number;
  readonly url: string | null;
}

function isPositiveFinite(value: number | null): value is number {
  return value !== null && Number.isFinite(value) && value > 0;
}

export function rankPixProviders(
  providers: readonly PixProviderRateInput[],
  currency: PixQuoteCurrency,
): PixRankingResult {
  const validEntries: ValidPixEntry[] = [];

  for (const provider of providers) {
    if (!provider.isPix) {
      continue;
    }
    const rawRate =
      currency === 'ARS'
        ? provider.brlArs
        : currency === 'USD'
          ? provider.brlUsd
          : provider.brlUsdt;
    if (!isPositiveFinite(rawRate)) {
      continue;
    }
    validEntries.push({
      slug: provider.slug,
      displayName: provider.displayName,
      rate: rawRate,
      url: provider.url,
    });
  }

  validEntries.sort((a, b) => {
    if (a.rate !== b.rate) {
      return a.rate - b.rate;
    }
    return a.slug.localeCompare(b.slug, 'en');
  });

  const [first, ...rest] = validEntries;
  if (first === undefined) {
    return { status: 'NO_QUOTES', currency };
  }

  const cheapest: RankedPixProvider = {
    slug: first.slug,
    displayName: first.displayName,
    rate: first.rate,
    rank: 1,
    diffFromCheapestPct: 0,
    url: first.url,
  };

  let sumRates = first.rate;
  let mostExpensive: RankedPixProvider = cheapest;
  const ranked: RankedPixProvider[] = [cheapest];

  rest.forEach((entry, offset) => {
    sumRates += entry.rate;
    const item: RankedPixProvider = {
      slug: entry.slug,
      displayName: entry.displayName,
      rate: entry.rate,
      rank: offset + 2,
      diffFromCheapestPct: (entry.rate - cheapest.rate) / cheapest.rate,
      url: entry.url,
    };
    ranked.push(item);
    mostExpensive = item;
  });

  const averageRate = sumRates / ranked.length;
  const savingsVsAveragePct = (averageRate - cheapest.rate) / averageRate;
  const savingsVsWorstPct = (mostExpensive.rate - cheapest.rate) / mostExpensive.rate;

  return {
    status: 'READY',
    currency,
    cheapest,
    mostExpensive,
    averageRate,
    savingsVsAveragePct,
    savingsVsWorstPct,
    ranked,
  };
}
