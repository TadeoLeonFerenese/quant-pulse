import { beforeEach, describe, expect, it } from 'vitest';
import { selectInvestmentsEvaluation, useInvestmentsStore } from './useInvestmentsStore';

describe('useInvestmentsStore', () => {
  beforeEach(() => {
    useInvestmentsStore.getState().reset();
  });

  it('defaults watchlist to NVDA, SONY, AAPL, SPY, MELI, AL30, GD30 and evaluates fail-closed', () => {
    const state = useInvestmentsStore.getState();
    expect(state.watchlist).toContain('NVDA');
    expect(state.watchlist).toContain('SONY');
    expect(state.watchlist).toContain('AL30');

    expect(selectInvestmentsEvaluation(state, true).canRecommend).toBe(false);

    state.setSnapshot({
      plazoFijoRates: [{ entity: 'Banco Test', tnaClients: 42, tnaNonClients: 40, url: null }],
      cedears: [
        { symbol: 'NVDA', kind: 'CEDEAR', price: 18500, bid: 18480, ask: 18520, pctChange: -2.2 },
        { symbol: 'SONY', kind: 'CEDEAR', price: 12000, bid: 11980, ask: 12020, pctChange: 1.4 },
      ],
      stocks: [
        { symbol: 'YPFD', kind: 'ACCION', price: 38000, bid: 37900, ask: 38100, pctChange: 1.2 },
      ],
      bonds: [
        { symbol: 'AL30', kind: 'BONO', price: 85000, bid: 84900, ask: 85100, pctChange: 0.3 },
      ],
      notes: [
        { symbol: 'S31E5', kind: 'LECAP', price: 120.8, bid: 120.5, ask: 121.0, pctChange: 0.1 },
      ],
      capturedAtMs: 1_000,
    });

    const evaluated = selectInvestmentsEvaluation(useInvestmentsStore.getState(), true);
    expect(evaluated.canRecommend).toBe(true);
    expect(evaluated.bestPlazoFijo?.entity).toBe('Banco Test');
    expect(evaluated.fixedIncomeEvaluation?.status).toBe('READY');
    expect(evaluated.cedears[0]?.quote.symbol).toBe('NVDA');
    expect(evaluated.cedears[0]?.evaluation.signal).toBe('OPPORTUNITY');
    expect(evaluated.bonds[0]?.quote.symbol).toBe('AL30');

    // Fail-closed gate blocks recommendations
    const blocked = selectInvestmentsEvaluation(useInvestmentsStore.getState(), false);
    expect(blocked.canRecommend).toBe(false);
    expect(blocked.cedears).toHaveLength(0);
  });

  it('adds and removes watchlist symbols cleanly', () => {
    useInvestmentsStore.getState().addSymbol('tsla');
    expect(useInvestmentsStore.getState().watchlist).toContain('TSLA');

    useInvestmentsStore.getState().removeSymbol('sony');
    expect(useInvestmentsStore.getState().watchlist).not.toContain('SONY');
  });
});
