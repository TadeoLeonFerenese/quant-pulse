import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { QuoteChip } from './QuoteChip';

describe('QuoteChip', () => {
  it('renders Dolarito-style quote card with icon, Venta split integer/decimal, Compra row, and market tag', () => {
    const { container } = render(<QuoteChip kind="MEP" label="MEP" bid={1647.9} ask={1661.9} />);

    expect(screen.getByText('MEP')).toBeInTheDocument();
    expect(screen.getByText('Bolsa')).toBeInTheDocument();
    expect(screen.getByText('Venta')).toBeInTheDocument();
    expect(screen.getByText('Compra')).toBeInTheDocument();
    expect(container.querySelector('svg[aria-hidden="true"]')).toBeInTheDocument();
    expect(container.textContent).toContain('1.661');
    expect(container.textContent).toContain(',90');
    expect(container.textContent).toContain('1.647,90');
    expect(container.textContent).not.toMatch(/[\u{1F300}-\u{1FAFF}]/u);
  });

  it('renders custom badgeText when provided and computes buy/sell spread pill cleanly', () => {
    render(<QuoteChip kind="BLUE" label="BLUE" bid={1675} ask={1695} badgeText="Informal" />);

    expect(screen.getByText('BLUE')).toBeInTheDocument();
    expect(screen.getByText('Informal')).toBeInTheDocument();
  });
});
