import { create } from 'zustand';
import { evaluateMacroSignal } from '@/application/macro/evaluateMacroSignal';
import type { FxQuoteMap, MacroSignalEvaluation } from '@/domain/macro/types';
import type { CarryTradeInput, RollingWindowDays } from '@/domain/math/macroArbitrage';

const MAX_GAP_HISTORY = 90;

export interface MacroStoreState {
  readonly quotes: FxQuoteMap | null;
  readonly blueGapHistory: readonly number[];
  readonly criptoGapHistory: readonly number[];
  readonly hasHydratedHistory: boolean;
  readonly windowDays: RollingWindowDays;
  readonly carryInput: CarryTradeInput | null;
  setQuotes: (quotes: FxQuoteMap) => void;
  setGapHistory: (blueGaps: readonly number[], criptoGaps: readonly number[]) => void;
  appendGapSample: (blueGap: number, criptoGap: number) => void;
  syncLiveGapSample: (blueGap: number, criptoGap: number) => void;
  setWindowDays: (windowDays: RollingWindowDays) => void;
  setCarryInput: (carryInput: CarryTradeInput | null) => void;
  reset: () => void;
}

function clampHistory(history: readonly number[]): readonly number[] {
  const finite = history.filter((value) => Number.isFinite(value));
  return finite.length > MAX_GAP_HISTORY ? finite.slice(finite.length - MAX_GAP_HISTORY) : finite;
}

function appendBounded(history: readonly number[], value: number): readonly number[] {
  const next = [...history, value];
  return next.length > MAX_GAP_HISTORY ? next.slice(next.length - MAX_GAP_HISTORY) : next;
}

function replaceTail(history: readonly number[], value: number): readonly number[] {
  if (history.length === 0) {
    return [value];
  }
  return [...history.slice(0, -1), value];
}

export const useMacroStore = create<MacroStoreState>((set) => ({
  quotes: null,
  blueGapHistory: [],
  criptoGapHistory: [],
  hasHydratedHistory: false,
  windowDays: 30,
  carryInput: null,

  setQuotes: (quotes) => {
    set({ quotes });
  },

  setGapHistory: (blueGaps, criptoGaps) => {
    set((prev) => ({
      blueGapHistory: blueGaps.length > 0 ? clampHistory(blueGaps) : prev.blueGapHistory,
      criptoGapHistory: criptoGaps.length > 0 ? clampHistory(criptoGaps) : prev.criptoGapHistory,
      hasHydratedHistory: true,
    }));
  },

  appendGapSample: (blueGap, criptoGap) => {
    set((prev) => ({
      blueGapHistory: appendBounded(prev.blueGapHistory, blueGap),
      criptoGapHistory: appendBounded(prev.criptoGapHistory, criptoGap),
    }));
  },

  syncLiveGapSample: (blueGap, criptoGap) => {
    set((prev) => ({
      blueGapHistory: prev.hasHydratedHistory
        ? replaceTail(prev.blueGapHistory, blueGap)
        : appendBounded(prev.blueGapHistory, blueGap),
      criptoGapHistory: prev.hasHydratedHistory
        ? replaceTail(prev.criptoGapHistory, criptoGap)
        : appendBounded(prev.criptoGapHistory, criptoGap),
    }));
  },

  setWindowDays: (windowDays) => {
    set({ windowDays });
  },

  setCarryInput: (carryInput) => {
    set({ carryInput });
  },

  reset: () => {
    set({
      quotes: null,
      blueGapHistory: [],
      criptoGapHistory: [],
      hasHydratedHistory: false,
      windowDays: 30,
      carryInput: null,
    });
  },
}));

export function selectMacroEvaluation(
  state: MacroStoreState,
  canRecommendArbitrage: boolean,
): MacroSignalEvaluation | null {
  if (state.quotes === null) {
    return null;
  }

  return evaluateMacroSignal({
    quotes: state.quotes,
    carryInput: state.carryInput,
    blueGapHistory: state.blueGapHistory,
    criptoGapHistory: state.criptoGapHistory,
    windowDays: state.windowDays,
    canRecommendArbitrage,
  });
}
