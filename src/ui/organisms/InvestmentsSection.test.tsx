import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { evaluateInvestmentsSignal } from '@/application/investments/evaluateInvestmentsSignal';
import type { InvestmentsMarketSnapshot } from '@/domain/investments/types';
import { InvestmentsSection } from './InvestmentsSection';

const sampleSnapshot: InvestmentsMarketSnapshot = {
  plazoFijoRates: [
    { entity: 'Banco VOII', tnaClients: 42, tnaNonClients: 42, url: 'https://voii.com.ar' },
    { entity: 'Banco Macro', tnaClients: 38, tnaNonClients: 35, url: 'https://macro.com.ar' },
  ],
  cedears: [
    { symbol: 'NVDA', kind: 'CEDEAR', price: 18500, bid: 18480, ask: 18520, pctChange: -2.4 },
    { symbol: 'SONY', kind: 'CEDEAR', price: 12000, bid: 11980, ask: 12020, pctChange: 1.5 },
    { symbol: 'KO', kind: 'CEDEAR', price: 9500, bid: 9490, ask: 9510, pctChange: -1.8 },
  ],
  stocks: [
    { symbol: 'YPFD', kind: 'ACCION', price: 38000, bid: 37900, ask: 38100, pctChange: 2.1 },
  ],
  bonds: [{ symbol: 'AL30', kind: 'BONO', price: 85000, bid: 84900, ask: 85100, pctChange: 0.3 }],
  notes: [{ symbol: 'S31E5', kind: 'LECAP', price: 120.8, bid: 120.5, ask: 121.0, pctChange: 0.2 }],
  capturedAtMs: 1_000,
};

describe('InvestmentsSection', () => {
  it('renders Plazo Fijo verdict, category explorer (CEDEARs, Acciones AR, Bonos, Bancos PF), live search, and 1-tap favorite star', async () => {
    const user = userEvent.setup();
    const onChangeDeval = vi.fn();
    const onToggleFavorite = vi.fn();
    const onOpenModal = vi.fn();

    const evaluation = evaluateInvestmentsSignal({
      snapshot: sampleSnapshot,
      watchlist: ['NVDA', 'SONY', 'AL30'],
      expectedMonthlyDevalPct: 2,
      canRecommend: true,
    });

    render(
      <InvestmentsSection
        evaluation={evaluation}
        watchlist={['NVDA', 'SONY', 'AL30']}
        expectedMonthlyDevalPct={2}
        onChangeExpectedMonthlyDevalPct={onChangeDeval}
        onToggleFavorite={onToggleFavorite}
        onOpenManageModal={onOpenModal}
      />,
    );

    expect(screen.getByText('Banco VOII')).toBeInTheDocument();
    expect(screen.getByText('42.0%')).toBeInTheDocument();
    expect(screen.getByText('Conviene Tasa')).toBeInTheDocument();

    expect(screen.getByText('NVDA')).toBeInTheDocument();
    expect(screen.getByText('SONY')).toBeInTheDocument();
    expect(screen.getByText('AL30')).toBeInTheDocument();

    // Browse Acciones AR category
    await user.click(screen.getByRole('button', { name: /Acciones AR/i }));
    expect(screen.getByText('YPFD')).toBeInTheDocument();

    // Star YPFD into favorites with 1 tap
    await user.click(screen.getByRole('button', { name: 'Guardar YPFD en favoritas' }));
    expect(onToggleFavorite).toHaveBeenCalledWith('YPFD');

    // Browse full Bancos PF ranking
    await user.click(screen.getByRole('button', { name: /Bancos PF/i }));
    expect(screen.getByText('Banco Macro')).toBeInTheDocument();

    // Live search across the full market finds KO even though it was not in favorites
    const search = screen.getByLabelText('Buscar inversión');
    await user.type(search, 'ko');
    expect(screen.getByRole('button', { name: 'Ver detalle de KO' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: '4% mes' }));
    expect(onChangeDeval).toHaveBeenCalledWith(4);

    await user.click(screen.getByRole('button', { name: 'Gestionar' }));
    expect(onOpenModal).toHaveBeenCalledTimes(1);
  });

  it('opens a detail sheet when tapping an asset and closes it with Escape', async () => {
    const user = userEvent.setup();
    const onToggleFavorite = vi.fn();

    const evaluation = evaluateInvestmentsSignal({
      snapshot: sampleSnapshot,
      watchlist: ['NVDA', 'SONY', 'AL30'],
      expectedMonthlyDevalPct: 2,
      canRecommend: true,
    });

    render(
      <InvestmentsSection
        evaluation={evaluation}
        watchlist={['NVDA', 'SONY', 'AL30']}
        expectedMonthlyDevalPct={2}
        onChangeExpectedMonthlyDevalPct={vi.fn()}
        onToggleFavorite={onToggleFavorite}
        onOpenManageModal={vi.fn()}
      />,
    );

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Ver detalle de NVDA' }));

    expect(screen.getByRole('dialog', { name: 'NVDA · NVIDIA' })).toBeInTheDocument();
    expect(screen.getByText('Puntas de mercado')).toBeInTheDocument();
    expect(screen.getByText('$ 18.480,00')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Quitar de favoritas/i }));
    expect(onToggleFavorite).toHaveBeenCalledWith('NVDA');

    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('shows neutral syncing state during initial bootstrap and fail-closed BLOCKED when degraded', () => {
    const blockedEval = evaluateInvestmentsSignal({
      snapshot: null,
      watchlist: ['NVDA'],
      expectedMonthlyDevalPct: 2,
      canRecommend: false,
    });

    const { rerender } = render(
      <InvestmentsSection
        evaluation={blockedEval}
        expectedMonthlyDevalPct={2}
        isLoading
        onChangeExpectedMonthlyDevalPct={vi.fn()}
        onOpenManageModal={vi.fn()}
      />,
    );

    expect(screen.getByText(/Sincronizando tasas y mercado/i)).toBeInTheDocument();
    expect(screen.queryByText('Bloqueado por integridad')).not.toBeInTheDocument();

    rerender(
      <InvestmentsSection
        evaluation={blockedEval}
        expectedMonthlyDevalPct={2}
        isLoading={false}
        onChangeExpectedMonthlyDevalPct={vi.fn()}
        onOpenManageModal={vi.fn()}
      />,
    );

    expect(screen.getByText('Bloqueado por integridad')).toBeInTheDocument();
  });
});
