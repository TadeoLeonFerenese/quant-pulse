import { beforeEach, describe, expect, it } from 'vitest';
import {
  readStoredInvestmentTracking,
  selectInvestmentsEvaluation,
  useInvestmentsStore,
} from './useInvestmentsStore';

describe('useInvestmentsStore', () => {
  beforeEach(() => {
    useInvestmentsStore.getState().reset();
  });

  it('defaults watchlist to NVDA, SONY, AAPL, SPY, MELI, AL30, GD30 and evaluates fail-closed', () => {
    const state = useInvestmentsStore.getState();
    expect(state.watchlist).toContain('NVDA');
    expect(state.watchlist).toContain('SONY');
    expect(state.watchlist).toContain('AL30');
    expect(state.tracked.NVDA).toBeDefined();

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

  it('adds, toggles, upserts full tracking config, and removes cleanly', () => {
    useInvestmentsStore.getState().addSymbol('tsla');
    expect(useInvestmentsStore.getState().watchlist).toContain('TSLA');
    expect(useInvestmentsStore.getState().tracked.TSLA).toBeDefined();

    useInvestmentsStore.getState().upsertTracking({
      symbol: ' nvda ',
      entryPrice: 16_000,
      quantity: 10,
      targetPrice: 22_000,
      stopLossPrice: 14_500,
      note: '  Compra escalonada  ',
    });

    const saved = useInvestmentsStore.getState().tracked.NVDA;
    expect(saved?.entryPrice).toBe(16_000);
    expect(saved?.quantity).toBe(10);
    expect(saved?.targetPrice).toBe(22_000);
    expect(saved?.stopLossPrice).toBe(14_500);
    expect(saved?.note).toBe('Compra escalonada');

    const rehydrated = readStoredInvestmentTracking();
    expect(rehydrated.NVDA?.entryPrice).toBe(16_000);

    useInvestmentsStore.getState().removeSymbol('sony');
    expect(useInvestmentsStore.getState().watchlist).not.toContain('SONY');
    expect(useInvestmentsStore.getState().tracked.SONY).toBeUndefined();
  });

  it('automatically migrates legacy favorites watchlist into investment tracking storage', () => {
    globalThis.localStorage.removeItem('quant-pulse:investments-tracking:v1');
    globalThis.localStorage.setItem(
      'quant-pulse:investments-watchlist:v1',
      JSON.stringify(['NVDA', 'YPFD', 'AL30D']),
    );

    const migrated = readStoredInvestmentTracking();
    expect(Object.keys(migrated)).toEqual(['NVDA', 'YPFD', 'AL30D']);
    expect(globalThis.localStorage.getItem('quant-pulse:investments-tracking:v1')).not.toBeNull();
  });
});
