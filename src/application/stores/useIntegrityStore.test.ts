import { beforeEach, describe, expect, it } from 'vitest';
import { STALE_THRESHOLD_MS } from '@/domain/integrity/freshness';
import {
  selectCanRecommendArbitrage,
  selectCanRecommendSource,
  selectGlobalIntegritySummary,
  useIntegrityStore,
} from './useIntegrityStore';

describe('useIntegrityStore', () => {
  beforeEach(() => {
    useIntegrityStore.getState().reset();
  });

  it('blocks arbitrage recommendations when no sources have been verified yet', () => {
    expect(selectCanRecommendArbitrage(useIntegrityStore.getState())).toBe(false);
  });

  it('unlocks arbitrage only when ALL tracked sources are FRESH and records trusted ticks only', () => {
    const store = useIntegrityStore.getState();

    store.recordOutcome(
      {
        sourceId: 'dolar-mep',
        status: 'FRESH',
        canRecommendArbitrage: true,
        snapshot: { sourceId: 'dolar-mep', data: { price: 1180 }, capturedAtMs: 1_000 },
        warningReason: null,
        lastAttemptAtMs: 1_000,
      },
      { value: 1180, timestampMs: 1_000 },
    );
    expect(selectCanRecommendArbitrage(useIntegrityStore.getState())).toBe(true);
    expect(useIntegrityStore.getState().baselines['dolar-mep']).toEqual([
      { value: 1180, timestampMs: 1_000 },
    ]);

    store.recordOutcome(
      {
        sourceId: 'binance-btc',
        status: 'ANOMALY_BLOCKED',
        canRecommendArbitrage: false,
        snapshot: null,
        warningReason: 'Outlier >4σ',
        lastAttemptAtMs: 1_200,
      },
      null,
    );

    expect(selectCanRecommendArbitrage(useIntegrityStore.getState())).toBe(false);
    expect(useIntegrityStore.getState().baselines['binance-btc']).toBeUndefined();
  });

  it('transitions FRESH sources to STALE and locks arbitrage when refreshFreshness passes 10 minutes', () => {
    useIntegrityStore.getState().recordOutcome(
      {
        sourceId: 'dolar-mep',
        status: 'FRESH',
        canRecommendArbitrage: true,
        snapshot: { sourceId: 'dolar-mep', data: { price: 1180 }, capturedAtMs: 10_000 },
        warningReason: null,
        lastAttemptAtMs: 10_000,
      },
      { value: 1180, timestampMs: 10_000 },
    );

    useIntegrityStore.getState().refreshFreshness(10_000 + STALE_THRESHOLD_MS + 1);

    const updated = useIntegrityStore.getState().sources['dolar-mep'];
    expect(updated?.status).toBe('STALE');
    expect(updated?.canRecommendArbitrage).toBe(false);
    expect(selectCanRecommendArbitrage(useIntegrityStore.getState())).toBe(false);
  });

  it('enforces domain-scoped selectCanRecommendSource without letting one degraded source break healthy FRESH domains', () => {
    const store = useIntegrityStore.getState();

    expect(selectCanRecommendSource(useIntegrityStore.getState(), 'macro:dolarapi')).toBe(false);

    store.recordOutcome(
      {
        sourceId: 'macro:dolarapi',
        status: 'FRESH',
        canRecommendArbitrage: true,
        snapshot: { sourceId: 'macro:dolarapi', data: {}, capturedAtMs: 2_000 },
        warningReason: null,
        lastAttemptAtMs: 2_000,
      },
      { value: 1200, timestampMs: 2_000 },
    );

    store.recordOutcome(
      {
        sourceId: 'pix:comparapix',
        status: 'OFFLINE_EMPTY',
        canRecommendArbitrage: false,
        snapshot: null,
        warningReason: 'CORS error',
        lastAttemptAtMs: 2_500,
      },
      null,
    );

    const state = useIntegrityStore.getState();
    expect(selectCanRecommendSource(state, 'macro:dolarapi')).toBe(true);
    expect(selectCanRecommendSource(state, 'pix:comparapix')).toBe(false);
    expect(selectCanRecommendSource(state, 'crypto:ADA')).toBe(false);
  });

  it('computes selectGlobalIntegritySummary with worst-case severity precedence, oldest non-null timestamp, and degradedSourceIds', () => {
    expect(selectGlobalIntegritySummary(useIntegrityStore.getState())).toEqual({
      status: 'OFFLINE_EMPTY',
      capturedAtMs: null,
      canRecommendArbitrage: false,
      warningReason: null,
      degradedSourceIds: [],
    });

    const store = useIntegrityStore.getState();
    store.recordOutcome(
      {
        sourceId: 'macro:dolarapi',
        status: 'FRESH',
        canRecommendArbitrage: true,
        snapshot: { sourceId: 'macro:dolarapi', data: {}, capturedAtMs: 5_000 },
        warningReason: null,
        lastAttemptAtMs: 5_000,
      },
      { value: 1200, timestampMs: 5_000 },
    );
    store.recordOutcome(
      {
        sourceId: 'crypto:ADA',
        status: 'FRESH',
        canRecommendArbitrage: true,
        snapshot: { sourceId: 'crypto:ADA', data: {}, capturedAtMs: 3_000 },
        warningReason: null,
        lastAttemptAtMs: 3_000,
      },
      { value: 0.6, timestampMs: 3_000 },
    );

    expect(selectGlobalIntegritySummary(useIntegrityStore.getState())).toEqual({
      status: 'FRESH',
      capturedAtMs: 3_000,
      canRecommendArbitrage: true,
      warningReason: null,
      degradedSourceIds: [],
    });

    // Add OFFLINE_FALLBACK, STALE, OFFLINE_EMPTY, ANOMALY_BLOCKED progressively to verify precedence
    store.recordOutcome(
      {
        sourceId: 'pix:comparapix',
        status: 'OFFLINE_FALLBACK',
        canRecommendArbitrage: false,
        snapshot: { sourceId: 'pix:comparapix', data: [], capturedAtMs: 2_000 },
        warningReason: 'PIX cache fallback',
        lastAttemptAtMs: 5_500,
      },
      null,
    );
    expect(selectGlobalIntegritySummary(useIntegrityStore.getState())).toEqual({
      status: 'OFFLINE_FALLBACK',
      capturedAtMs: 2_000,
      canRecommendArbitrage: false,
      warningReason: 'PIX cache fallback',
      degradedSourceIds: ['pix:comparapix'],
    });

    store.recordOutcome(
      {
        sourceId: 'crypto:BTC',
        status: 'STALE',
        canRecommendArbitrage: false,
        snapshot: { sourceId: 'crypto:BTC', data: {}, capturedAtMs: 1_000 },
        warningReason: 'BTC stale',
        lastAttemptAtMs: 6_000,
      },
      null,
    );
    expect(selectGlobalIntegritySummary(useIntegrityStore.getState()).status).toBe('STALE');
    expect(selectGlobalIntegritySummary(useIntegrityStore.getState()).capturedAtMs).toBe(1_000);

    store.recordOutcome(
      {
        sourceId: 'crypto:ETH',
        status: 'OFFLINE_EMPTY',
        canRecommendArbitrage: false,
        snapshot: null,
        warningReason: 'ETH offline',
        lastAttemptAtMs: 6_100,
      },
      null,
    );
    expect(selectGlobalIntegritySummary(useIntegrityStore.getState()).status).toBe('OFFLINE_EMPTY');

    store.recordOutcome(
      {
        sourceId: 'crypto:SOL',
        status: 'ANOMALY_BLOCKED',
        canRecommendArbitrage: false,
        snapshot: { sourceId: 'crypto:SOL', data: {}, capturedAtMs: 4_000 },
        warningReason: 'SOL >4σ anomaly',
        lastAttemptAtMs: 6_200,
      },
      null,
    );
    const worst = selectGlobalIntegritySummary(useIntegrityStore.getState());
    expect(worst).toEqual({
      status: 'ANOMALY_BLOCKED',
      capturedAtMs: 1_000,
      canRecommendArbitrage: false,
      warningReason: 'SOL >4σ anomaly',
      degradedSourceIds: ['crypto:BTC', 'crypto:ETH', 'crypto:SOL', 'pix:comparapix'],
    });
  });

  it('removes source and baseline cleanly via removeSource so removed failed symbols do not permanently degrade header status', () => {
    const store = useIntegrityStore.getState();

    store.recordOutcome(
      {
        sourceId: 'macro:dolarapi',
        status: 'FRESH',
        canRecommendArbitrage: true,
        snapshot: { sourceId: 'macro:dolarapi', data: {}, capturedAtMs: 5_000 },
        warningReason: null,
        lastAttemptAtMs: 5_000,
      },
      { value: 1200, timestampMs: 5_000 },
    );

    store.recordOutcome(
      {
        sourceId: 'crypto:AVAX',
        status: 'OFFLINE_EMPTY',
        canRecommendArbitrage: false,
        snapshot: null,
        warningReason: 'HTTP 400',
        lastAttemptAtMs: 5_100,
      },
      { value: 25, timestampMs: 5_000 },
    );

    expect(selectGlobalIntegritySummary(useIntegrityStore.getState()).status).toBe('OFFLINE_EMPTY');

    useIntegrityStore.getState().removeSource('crypto:AVAX');

    const after = useIntegrityStore.getState();
    expect(after.sources['crypto:AVAX']).toBeUndefined();
    expect(after.baselines['crypto:AVAX']).toBeUndefined();
    expect(selectGlobalIntegritySummary(after)).toEqual({
      status: 'FRESH',
      capturedAtMs: 5_000,
      canRecommendArbitrage: true,
      warningReason: null,
      degradedSourceIds: [],
    });
  });
});
