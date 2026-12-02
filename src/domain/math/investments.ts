export type MarketAssetKind = 'CEDEAR' | 'ACCION' | 'BONO' | 'LECAP';

export type FixedIncomeVerdict = 'FAVORS_RATE' | 'FAVORS_DOLLAR' | 'NEUTRAL';

export interface FixedIncomeEvaluationInput {
  readonly tnaPct: number;
  readonly expectedMonthlyDevalPct: number;
}

export type FixedIncomeEvaluationResult =
  | { readonly status: 'INVALID_INPUT' }
  | {
      readonly status: 'READY';
      readonly tnaPct: number;
      readonly teaPct: number;
      readonly monthlyYieldPct: number;
      readonly realSpreadOverDevalPct: number;
      readonly verdict: FixedIncomeVerdict;
      readonly plainSummary: string;
    };

export interface MarketAssetSignalInput {
  readonly symbol: string;
  readonly kind: MarketAssetKind;
  readonly price: number;
  readonly bid: number | null;
  readonly ask: number | null;
  readonly pctChange: number | null;
}

export type MarketAssetSignalLevel =
  'OPPORTUNITY' | 'TREND_UP' | 'NEUTRAL' | 'WAIT' | 'CAUTION' | 'BLOCKED';

export interface MarketAssetSignalResult {
  readonly symbol: string;
  readonly kind: MarketAssetKind;
  readonly signal: MarketAssetSignalLevel;
  readonly spreadPct: number | null;
  readonly plainSummary: string;
}

const NEUTRAL_SPREAD_BAND_PCT = 0.25;
const HIGH_SPREAD_THRESHOLD_PCT = 2.5;
const OVEREXTENDED_DAILY_PCT = 4.0;
const PULLBACK_OPPORTUNITY_MIN_PCT = -6.0;
const PULLBACK_OPPORTUNITY_MAX_PCT = -1.5;
const POSITIVE_TREND_MIN_PCT = 0.8;

export function tnaToEffectiveMonthlyRate(tnaPct: number): number | null {
  if (!Number.isFinite(tnaPct) || tnaPct < 0) {
    return null;
  }
  return tnaPct / 12;
}

export function tnaToTeaPct(tnaPct: number): number | null {
  const monthlyPct = tnaToEffectiveMonthlyRate(tnaPct);
  if (monthlyPct === null) {
    return null;
  }
  return (Math.pow(1 + monthlyPct / 100, 12) - 1) * 100;
}

export function evaluateFixedIncomeOpportunity(
  input: FixedIncomeEvaluationInput,
): FixedIncomeEvaluationResult {
  const monthlyYieldPct = tnaToEffectiveMonthlyRate(input.tnaPct);
  const teaPct = tnaToTeaPct(input.tnaPct);

  if (
    monthlyYieldPct === null ||
    teaPct === null ||
    !Number.isFinite(input.expectedMonthlyDevalPct) ||
    input.expectedMonthlyDevalPct <= -100
  ) {
    return { status: 'INVALID_INPUT' };
  }

  const realSpreadOverDevalPct = monthlyYieldPct - input.expectedMonthlyDevalPct;

  if (realSpreadOverDevalPct > NEUTRAL_SPREAD_BAND_PCT) {
    return {
      status: 'READY',
      tnaPct: input.tnaPct,
      teaPct,
      monthlyYieldPct,
      realSpreadOverDevalPct,
      verdict: 'FAVORS_RATE',
      plainSummary: `La tasa mensual (${monthlyYieldPct.toFixed(2)}%) supera la suba esperada del dólar (${input.expectedMonthlyDevalPct.toFixed(2)}%). Conviene hacer tasa.`,
    };
  }

  if (realSpreadOverDevalPct < -NEUTRAL_SPREAD_BAND_PCT) {
    return {
      status: 'READY',
      tnaPct: input.tnaPct,
      teaPct,
      monthlyYieldPct,
      realSpreadOverDevalPct,
      verdict: 'FAVORS_DOLLAR',
      plainSummary: `La suba esperada del dólar (${input.expectedMonthlyDevalPct.toFixed(2)}%) le gana a la tasa (${monthlyYieldPct.toFixed(2)}%). Conviene dolarizarse.`,
    };
  }

  return {
    status: 'READY',
    tnaPct: input.tnaPct,
    teaPct,
    monthlyYieldPct,
    realSpreadOverDevalPct,
    verdict: 'NEUTRAL',
    plainSummary: `Tasa (${monthlyYieldPct.toFixed(2)}%) y dólar esperado (${input.expectedMonthlyDevalPct.toFixed(2)}%) están parejos. Diversificá mitad y mitad.`,
  };
}

function computeSpreadPct(price: number, bid: number | null, ask: number | null): number | null {
  if (
    bid === null ||
    ask === null ||
    !Number.isFinite(bid) ||
    !Number.isFinite(ask) ||
    bid <= 0 ||
    ask < bid
  ) {
    return null;
  }
  return ((ask - bid) / price) * 100;
}

export function evaluateMarketAssetSignal(input: MarketAssetSignalInput): MarketAssetSignalResult {
  if (!Number.isFinite(input.price) || input.price <= 0) {
    return {
      symbol: input.symbol,
      kind: input.kind,
      signal: 'BLOCKED',
      spreadPct: null,
      plainSummary: 'Sin precio verificado para recomendar.',
    };
  }

  const spreadPct = computeSpreadPct(input.price, input.bid, input.ask);
  if (spreadPct !== null && spreadPct >= HIGH_SPREAD_THRESHOLD_PCT) {
    return {
      symbol: input.symbol,
      kind: input.kind,
      signal: 'CAUTION',
      spreadPct,
      plainSummary: `Tiene spread alto (${spreadPct.toFixed(2)}%) entre compra y venta. Poca liquidez: operá solo con orden límite.`,
    };
  }

  const change = input.pctChange !== null && Number.isFinite(input.pctChange) ? input.pctChange : 0;

  if (change >= OVEREXTENDED_DAILY_PCT) {
    return {
      symbol: input.symbol,
      kind: input.kind,
      signal: 'WAIT',
      spreadPct,
      plainSummary: `Ya subió fuerte hoy (+${change.toFixed(2)}%). Evitá perseguir el precio; esperá un respiro para entrar.`,
    };
  }

  if (change <= PULLBACK_OPPORTUNITY_MAX_PCT && change >= PULLBACK_OPPORTUNITY_MIN_PCT) {
    return {
      symbol: input.symbol,
      kind: input.kind,
      signal: 'OPPORTUNITY',
      spreadPct,
      plainSummary: `Retroceso sano (${change.toFixed(2)}%) con spread controlado. Buen punto para entrada escalonada si buscás mediano plazo.`,
    };
  }

  if (change >= POSITIVE_TREND_MIN_PCT) {
    return {
      symbol: input.symbol,
      kind: input.kind,
      signal: 'TREND_UP',
      spreadPct,
      plainSummary: `Tendencia alcista moderada (+${change.toFixed(2)}%) con buena liquidez. Acompaña momentum positivo.`,
    };
  }

  return {
    symbol: input.symbol,
    kind: input.kind,
    signal: 'NEUTRAL',
    spreadPct,
    plainSummary:
      input.kind === 'CEDEAR'
        ? 'Precio estable hoy. Ideal para acumular de a poco en dólares implícitos.'
        : input.kind === 'ACCION'
          ? 'Acción local estable hoy. Seguí el volumen antes de ampliar posición.'
          : 'Cotización estable dentro de rango normal.',
  };
}
