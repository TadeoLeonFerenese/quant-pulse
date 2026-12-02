import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import type { FxQuoteMap } from '@/domain/macro/types';
import { CarryTradeSimulatorCard } from './CarryTradeSimulatorCard';

const sampleQuotes: FxQuoteMap = {
  MEP: { kind: 'MEP', bid: 1190, ask: 1200, updatedAtMs: 1_000 },
  CCL: { kind: 'CCL', bid: 1210, ask: 1220, updatedAtMs: 1_000 },
  BLUE: { kind: 'BLUE', bid: 1240, ask: 1260, updatedAtMs: 1_000 },
  CRIPTO: { kind: 'CRIPTO', bid: 1220, ask: 1236, updatedAtMs: 1_000 },
};

describe('CarryTradeSimulatorCard', () => {
  it('calculates real-time carry trade in USD and ARS, updates verdict from Conviene Tasa to Conviene Dólar, and handles invalid input without NaN', async () => {
    const user = userEvent.setup();

    const { container } = render(<CarryTradeSimulatorCard quotes={sampleQuotes} canRecommend />);

    expect(container.querySelector('section')?.className).toContain('h-fit');
    // Default parameters: 1000 USD, TNA 48%, 30d, 0.83% deval, 0.5% fee, 0.2% slippage -> FAVORS_CARRY
    expect(screen.getByText('Conviene Tasa')).toBeInTheDocument();
    expect(screen.getByText(/Dólar equilibrio/i)).toBeInTheDocument();

    // Raise expected devaluation to 10% -> FAVORS_DOLLAR
    const devalInput = screen.getByLabelText(/Devaluación esperada/i);
    await user.clear(devalInput);
    await user.type(devalInput, '10');
    expect(screen.getByText('Conviene Dólar')).toBeInTheDocument();

    // Switch to Pro mode to access TEA & expert fields, then switch currency to ARS & rate kind to TEA
    await user.click(screen.getByRole('button', { name: 'Pro' }));
    await user.selectOptions(screen.getByLabelText('Moneda'), 'ARS');
    await user.selectOptions(screen.getByLabelText('Tipo de tasa'), 'TEA');
    expect(screen.getByText('Conviene Dólar')).toBeInTheDocument();

    // Clear capital -> validation hint, zero NaN
    const capitalInput = screen.getByLabelText(/Capital/i);
    await user.clear(capitalInput);
    expect(screen.getByText(/Ingresá parámetros válidos/i)).toBeInTheDocument();
    expect(container.textContent).not.toContain('NaN');
    expect(container.textContent).not.toContain('Infinity');
  });

  it('locks recommendation verdict to Bloqueado por integridad when macro:dolarapi is not FRESH', () => {
    render(<CarryTradeSimulatorCard quotes={sampleQuotes} canRecommend={false} />);

    expect(screen.getByText('Bloqueado por integridad')).toBeInTheDocument();
    expect(screen.queryByText('Conviene Tasa')).not.toBeInTheDocument();
    expect(screen.queryByText('Conviene Dólar')).not.toBeInTheDocument();
  });
});
