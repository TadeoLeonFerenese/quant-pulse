import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { evaluateInvestmentsSignal } from '@/application/investments/evaluateInvestmentsSignal';
import type { InvestmentsMarketSnapshot } from '@/domain/investments/types';
import { InvestmentsSection } from './InvestmentsSection';

const sampleSnapshot: InvestmentsMarketSnapshot = {
  plazoFijoRates: [{ entity: 'Banco VOII', tnaClients: 42, tnaNonClients: 42, url: null }],
  cedears: [
    { symbol: 'NVDA', kind: 'CEDEAR', price: 18500, bid: 18480, ask: 18520, pctChange: -2.4 },
    { symbol: 'SONY', kind: 'CEDEAR', price: 12000, bid: 11980, ask: 12020, pctChange: 1.5 },
  ],
  bonds: [{ symbol: 'AL30', kind: 'BONO', price: 85000, bid: 84900, ask: 85100, pctChange: 0.3 }],
  capturedAtMs: 1_000,
};

describe('InvestmentsSection', () => {
  it('renders Plazo Fijo rate + verdict, Bonds, and CEDEARs (NVDA, SONY) with plain-language guidance', async () => {
    const user = userEvent.setup();
    const onChangeDeval = vi.fn();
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
        expectedMonthlyDevalPct={2}
        onChangeExpectedMonthlyDevalPct={onChangeDeval}
        onOpenManageModal={onOpenModal}
      />,
    );

    expect(screen.getByText('Banco VOII')).toBeInTheDocument();
    expect(screen.getByText('42.0%')).toBeInTheDocument();
    expect(screen.getByText('Conviene Tasa')).toBeInTheDocument();

    expect(screen.getByText('NVDA')).toBeInTheDocument();
    expect(screen.getByText('SONY')).toBeInTheDocument();
    expect(screen.getByText('AL30')).toBeInTheDocument();
    expect(screen.getByText('Buen punto')).toBeInTheDocument();
    expect(screen.getByText('Alcista')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: '4% mes' }));
    expect(onChangeDeval).toHaveBeenCalledWith(4);

    await user.click(screen.getByRole('button', { name: 'Gestionar' }));
    expect(onOpenModal).toHaveBeenCalledTimes(1);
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
