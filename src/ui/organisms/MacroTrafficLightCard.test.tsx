import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type { FxQuoteMap, MacroSignalEvaluation } from '@/domain/macro/types';
import { MacroTrafficLightCard } from './MacroTrafficLightCard';

const sampleQuotes: FxQuoteMap = {
  MEP: { kind: 'MEP', bid: 1180, ask: 1200, updatedAtMs: 1_000 },
  CCL: { kind: 'CCL', bid: 1200, ask: 1220, updatedAtMs: 1_000 },
  BLUE: { kind: 'BLUE', bid: 1240, ask: 1260, updatedAtMs: 1_000 },
  CRIPTO: { kind: 'CRIPTO', bid: 1215, ask: 1236, updatedAtMs: 1_000 },
};

const opportunityEval: MacroSignalEvaluation = {
  trafficLight: 'OPPORTUNITY',
  canRecommendArbitrage: true,
  headline: 'Anomalía estadística de brecha (|Z| > 2.0): oportunidad de convergencia',
  mepVsBlueSpreadPct: 0.05,
  mepVsCriptoSpreadPct: 0.03,
  carryTrade: null,
  blueZScore: {
    status: 'READY',
    windowDays: 30,
    mean: 0.03,
    stdDev: 0.0085,
    zScore: 2.35,
    signal: 'PREMIUM_ANOMALY',
    reversionProbability: 0.981,
  },
  criptoZScore: {
    status: 'INSUFFICIENT_HISTORY',
    requiredSamples: 30,
    availableSamples: 5,
  },
};

describe('MacroTrafficLightCard', () => {
  it('renders OPPORTUNITY traffic light pill (non-interactive span), 4 FX quotes, spreads, Z-Score, and |Z| > 2.0 convergence alert', () => {
    const { container } = render(
      <MacroTrafficLightCard
        quotes={sampleQuotes}
        evaluation={opportunityEval}
        windowDays={30}
        onChangeWindowDays={vi.fn()}
      />,
    );

    const card = container.querySelector('section');
    expect(card?.className).toContain('h-fit');
    expect(card?.className).not.toContain('min-h-[');

    const pill = screen.getByText('Oportunidad').closest('span[data-tone]');
    expect(pill?.tagName).toBe('SPAN');

    expect(screen.getByText('MEP')).toBeInTheDocument();
    expect(screen.getByText('CCL')).toBeInTheDocument();
    expect(screen.getByText('BLUE')).toBeInTheDocument();
    expect(screen.getByText('CRIPTO')).toBeInTheDocument();

    expect(screen.getByText(/\+5\.00%/)).toBeInTheDocument();
    expect(screen.getByText(/\+3\.00%/)).toBeInTheDocument();
    expect(screen.getByText('Termómetro de brecha')).toBeInTheDocument();
    expect(screen.getByText(/caro vs\. promedio/i)).toBeInTheDocument();
    expect(screen.getByText(/Z = \+2\.35σ/)).toBeInTheDocument();
    expect(screen.getByText(/98\.1%/)).toBeInTheDocument();
  });

  it('opens an accessible detail sheet explaining the gap thermometer and statistical metrics on tap', async () => {
    const user = userEvent.setup();

    render(
      <MacroTrafficLightCard
        quotes={sampleQuotes}
        evaluation={opportunityEval}
        windowDays={30}
        onChangeWindowDays={vi.fn()}
      />,
    );

    await user.click(screen.getByRole('button', { name: /Ver detalle de Brecha Blue\/MEP/i }));

    const dialog = screen.getByRole('dialog', { name: 'Brecha Blue/MEP' });
    expect(dialog).toHaveAttribute('data-placement', 'sheet');
    expect(within(dialog).getByText('Promedio 30d')).toBeInTheDocument();
    expect(within(dialog).getByText('+3.00%')).toBeInTheDocument();
    expect(within(dialog).getByText('0.85%')).toBeInTheDocument();
    expect(within(dialog).getAllByText(/desvíos estándar/i).length).toBeGreaterThan(0);

    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('toggles rolling window between 30d and 90d and shows INSUFFICIENT_HISTORY progress without NaN', async () => {
    const user = userEvent.setup();
    const onChangeWindowDays = vi.fn();

    const insufficientEval: MacroSignalEvaluation = {
      ...opportunityEval,
      trafficLight: 'NEUTRAL',
      headline: 'Brechas y tasa dentro de rango normal',
      blueZScore: {
        status: 'INSUFFICIENT_HISTORY',
        requiredSamples: 90,
        availableSamples: 1,
      },
    };

    render(
      <MacroTrafficLightCard
        quotes={sampleQuotes}
        evaluation={insufficientEval}
        windowDays={30}
        onChangeWindowDays={onChangeWindowDays}
      />,
    );

    expect(screen.getByText('1/90 muestras')).toBeInTheDocument();
    expect(screen.queryByText(/NaN/)).not.toBeInTheDocument();

    const btn90 = screen.getByRole('button', { name: '90d' });
    expect(btn90.className).toContain('h-9');
    await user.click(btn90);
    expect(onChangeWindowDays).toHaveBeenCalledWith(90);
  });

  it('renders CAUTION and BLOCKED states clearly', () => {
    const cautionEval: MacroSignalEvaluation = {
      ...opportunityEval,
      trafficLight: 'CAUTION',
      headline: 'Cobertura en dólar supera la tasa neta proyectada',
    };

    const { rerender } = render(
      <MacroTrafficLightCard
        quotes={sampleQuotes}
        evaluation={cautionEval}
        windowDays={30}
        onChangeWindowDays={vi.fn()}
      />,
    );
    expect(screen.getByText('Cautela')).toBeInTheDocument();

    const blockedEval: MacroSignalEvaluation = {
      ...opportunityEval,
      trafficLight: 'BLOCKED',
      canRecommendArbitrage: false,
      headline: 'Recomendaciones bloqueadas por integridad de datos',
    };

    rerender(
      <MacroTrafficLightCard
        quotes={sampleQuotes}
        evaluation={blockedEval}
        windowDays={30}
        onChangeWindowDays={vi.fn()}
      />,
    );
    expect(screen.getByText('Bloqueado por integridad')).toBeInTheDocument();
  });
});
