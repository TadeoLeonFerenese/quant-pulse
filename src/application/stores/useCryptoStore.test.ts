import { beforeEach, describe, expect, it } from 'vitest';
import type { CryptoMarketSnapshot } from '@/domain/crypto/types';
import { readStoredTracking, selectCryptoEvaluation, useCryptoStore } from './useCryptoStore';

const adaSnapshot: CryptoMarketSnapshot = {
  symbol: 'ADA',
  pair: 'ADAUSDT',
  markPrice: 0.6,
  fundingRate: 0.0001,
  openInterest: 200_000_000,
  openInterestChangePct: 0.02,
  dailyCloses: [
    0.58, 0.585, 0.582, 0.586, 0.584, 0.588, 0.585, 0.589, 0.587, 0.59, 0.588, 0.591, 0.589, 0.593,
    0.59, 0.594, 0.592, 0.595, 0.593, 0.596, 0.595, 0.6,
  ],
  capturedAtMs: 1_700_000_000_000,
};

describe('useCryptoStore', () => {
  beforeEach(() => {
    useCryptoStore.getState().reset();
  });

  it('initializes with expanded default watchlist and default tracked entries, and supports adding, removing, and toggling tracking', () => {
    const initial = useCryptoStore.getState().watchlist;
    expect(initial.length).toBeGreaterThanOrEqual(12);
    expect(initial.slice(0, 7)).toEqual(['BTC', 'ETH', 'ADA', 'SOL', 'BNB', 'XRP', 'LINK']);
    expect(useCryptoStore.getState().favorites).toEqual(['BTC', 'ETH', 'ADA', 'SOL']);
    expect(Object.keys(useCryptoStore.getState().tracked)).toEqual(['BTC', 'ETH', 'ADA', 'SOL']);

    useCryptoStore.getState().addSymbol(' avax ');
    useCryptoStore.getState().addSymbol('ADA'); // duplicate ignored
    expect(useCryptoStore.getState().watchlist).toContain('AVAX');
    expect(useCryptoStore.getState().watchlist.filter((s) => s === 'ADA')).toHaveLength(1);

    // Toggle tracking on and off
    useCryptoStore.getState().toggleTracked('avax');
    expect(useCryptoStore.getState().tracked.AVAX).toBeDefined();
    expect(useCryptoStore.getState().favorites).toContain('AVAX');
    useCryptoStore.getState().toggleTracked('AVAX');
    expect(useCryptoStore.getState().tracked.AVAX).toBeUndefined();
    expect(useCryptoStore.getState().favorites).not.toContain('AVAX');

    // Removing a tracked symbol cleans it from tracked and favorites too
    useCryptoStore.getState().toggleFavorite('AVAX');
    useCryptoStore.getState().removeSymbol('AVAX');
    expect(useCryptoStore.getState().watchlist).not.toContain('AVAX');
    expect(useCryptoStore.getState().tracked.AVAX).toBeUndefined();
    expect(useCryptoStore.getState().favorites).not.toContain('AVAX');
  });

  it('upserts and persists full tracking config (entryPrice, quantity, targetPrice, stopLossPrice, note) and removes cleanly', () => {
    useCryptoStore.getState().upsertTracking({
      symbol: ' ada ',
      entryPrice: 0.55,
      quantity: 1_000,
      targetPrice: 0.95,
      stopLossPrice: 0.45,
      note: '  DCA largo plazo  ',
    });

    const saved = useCryptoStore.getState().tracked.ADA;
    expect(saved?.entryPrice).toBe(0.55);
    expect(saved?.quantity).toBe(1_000);
    expect(saved?.targetPrice).toBe(0.95);
    expect(saved?.stopLossPrice).toBe(0.45);
    expect(saved?.note).toBe('DCA largo plazo');

    // Persisted to localStorage and readable back
    const rehydrated = readStoredTracking();
    expect(rehydrated.ADA?.entryPrice).toBe(0.55);
    expect(rehydrated.ADA?.targetPrice).toBe(0.95);

    // Remove tracking keeps coin in watchlist but removes from tracked
    useCryptoStore.getState().removeTracking('ADA');
    expect(useCryptoStore.getState().tracked.ADA).toBeUndefined();
    expect(useCryptoStore.getState().watchlist).toContain('ADA');
  });

  it('automatically migrates legacy favorites from localStorage into tracking entries', () => {
    globalThis.localStorage.removeItem('quant-pulse:crypto-tracking:v1');
    globalThis.localStorage.setItem(
      'quant-pulse:crypto-favorites:v1',
      JSON.stringify(['BTC', 'ADA', 'LINK']),
    );

    const migrated = readStoredTracking();
    expect(Object.keys(migrated)).toEqual(['BTC', 'ADA', 'LINK']);
    expect(globalThis.localStorage.getItem('quant-pulse:crypto-tracking:v1')).not.toBeNull();
  });

  it('stores Fear & Greed snapshot independently and resets cleanly', () => {
    useCryptoStore.getState().setFearGreed({
      current: { value: 28, zone: 'FEAR', timestampMs: 1_700_000_000_000 },
      previousDay: { value: 32, zone: 'FEAR', timestampMs: 1_699_913_600_000 },
      lastWeek: null,
      lastMonth: null,
      history: [{ value: 28, zone: 'FEAR', timestampMs: 1_700_000_000_000 }],
      capturedAtMs: 1_700_000_005_000,
    });
    expect(useCryptoStore.getState().fearGreed?.current.value).toBe(28);

    useCryptoStore.getState().reset();
    expect(useCryptoStore.getState().fearGreed).toBeNull();
  });

  it('evaluates stored ADA snapshot and respects Core 3 fail-closed gate', () => {
    expect(selectCryptoEvaluation(useCryptoStore.getState(), 'ADA', 0.78, true)).toBeNull();

    useCryptoStore.getState().setSnapshot(adaSnapshot);

    const unlocked = selectCryptoEvaluation(useCryptoStore.getState(), 'ada', 0.78, true);
    expect(unlocked?.signal).toBe('VIABLE_ENTRY');

    const blocked = selectCryptoEvaluation(useCryptoStore.getState(), 'ADA', 0.78, false);
    expect(blocked?.signal).toBe('BLOCKED');
    expect(blocked?.canRecommendArbitrage).toBe(false);
  });
});
