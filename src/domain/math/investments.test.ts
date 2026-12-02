import { describe, expect, it } from 'vitest';
import {
  evaluateFixedIncomeOpportunity,
  evaluateMarketAssetSignal,
  tnaToEffectiveMonthlyRate,
  tnaToTeaPct,
} from './investments';

describe('investments quantitative math', () => {
  it('converts TNA (%) to TEA (%) and monthly effective rate without NaN', () => {
    expect(tnaToTeaPct(36)).toBeCloseTo((Math.pow(1 + 0.36 / 12, 12) - 1) * 100, 6);
    expect(tnaToEffectiveMonthlyRate(36)).toBeCloseTo(3, 6);
    expect(tnaToTeaPct(0)).toBe(0);
    expect(tnaToTeaPct(-5)).toBeNull();
    expect(tnaToTeaPct(Number.NaN)).toBeNull();
    expect(tnaToEffectiveMonthlyRate(Number.POSITIVE_INFINITY)).toBeNull();
  });

  it('evaluates fixed income (Plazo Fijo / Money Market) vs expected monthly devaluation', () => {
    const favorable = evaluateFixedIncomeOpportunity({
      tnaPct: 48,
      expectedMonthlyDevalPct: 2,
    });
    expect(favorable.status).toBe('READY');
    if (favorable.status === 'READY') {
      expect(favorable.verdict).toBe('FAVORS_RATE');
      expect(favorable.monthlyYieldPct).toBeCloseTo(4, 6);
      expect(favorable.realSpreadOverDevalPct).toBeCloseTo(2, 6);
      expect(favorable.plainSummary).toContain('supera');
    }

    const unfavorable = evaluateFixedIncomeOpportunity({
      tnaPct: 24,
      expectedMonthlyDevalPct: 5,
    });
    expect(unfavorable.status).toBe('READY');
    if (unfavorable.status === 'READY') {
      expect(unfavorable.verdict).toBe('FAVORS_DOLLAR');
      expect(unfavorable.plainSummary).toContain('dólar');
    }

    const neutral = evaluateFixedIncomeOpportunity({
      tnaPct: 36,
      expectedMonthlyDevalPct: 3.1,
    });
    expect(neutral.status).toBe('READY');
    if (neutral.status === 'READY') {
      expect(neutral.verdict).toBe('NEUTRAL');
    }

    expect(
      evaluateFixedIncomeOpportunity({ tnaPct: Number.NaN, expectedMonthlyDevalPct: 2 }),
    ).toEqual({ status: 'INVALID_INPUT' });
    expect(evaluateFixedIncomeOpportunity({ tnaPct: 36, expectedMonthlyDevalPct: -120 })).toEqual({
      status: 'INVALID_INPUT',
    });
  });

  it('evaluates market assets (CEDEAR / BONO / LECAP) with spread liquidity guard and plain-language guidance', () => {
    const opportunity = evaluateMarketAssetSignal({
      symbol: 'NVDA',
      kind: 'CEDEAR',
      price: 18500,
      bid: 18480,
      ask: 18520,
      pctChange: -3.2,
    });
    expect(opportunity.signal).toBe('OPPORTUNITY');
    expect(opportunity.spreadPct).toBeCloseTo(((18520 - 18480) / 18500) * 100, 6);
    expect(opportunity.plainSummary.length).toBeGreaterThan(15);

    const trendUp = evaluateMarketAssetSignal({
      symbol: 'SONY',
      kind: 'CEDEAR',
      price: 12000,
      bid: 11980,
      ask: 12020,
      pctChange: 1.8,
    });
    expect(trendUp.signal).toBe('TREND_UP');

    const overextended = evaluateMarketAssetSignal({
      symbol: 'AL30',
      kind: 'BONO',
      price: 85000,
      bid: 84900,
      ask: 85100,
      pctChange: 6.4,
    });
    expect(overextended.signal).toBe('WAIT');
    expect(overextended.plainSummary).toContain('subió fuerte');

    const illiquid = evaluateMarketAssetSignal({
      symbol: 'RARE',
      kind: 'CEDEAR',
      price: 1000,
      bid: 940,
      ask: 1060,
      pctChange: 0.5,
    });
    expect(illiquid.signal).toBe('CAUTION');
    expect(illiquid.plainSummary).toContain('spread');

    const neutral = evaluateMarketAssetSignal({
      symbol: 'AAPL',
      kind: 'CEDEAR',
      price: 15000,
      bid: null,
      ask: null,
      pctChange: 0.2,
    });
    expect(neutral.signal).toBe('NEUTRAL');
    expect(neutral.spreadPct).toBeNull();

    const neutralBond = evaluateMarketAssetSignal({
      symbol: 'GD30',
      kind: 'BONO',
      price: 88000,
      bid: 87900,
      ask: 88100,
      pctChange: null,
    });
    expect(neutralBond.signal).toBe('NEUTRAL');
    expect(neutralBond.plainSummary).toContain('rango normal');

    const neutralStock = evaluateMarketAssetSignal({
      symbol: 'YPFD',
      kind: 'ACCION',
      price: 38000,
      bid: 37950,
      ask: 38050,
      pctChange: 0.1,
    });
    expect(neutralStock.signal).toBe('NEUTRAL');
    expect(neutralStock.plainSummary).toContain('Acción local');

    const invalid = evaluateMarketAssetSignal({
      symbol: 'BAD',
      kind: 'CEDEAR',
      price: 0,
      bid: null,
      ask: null,
      pctChange: 1,
    });
    expect(invalid.signal).toBe('BLOCKED');
  });
});
