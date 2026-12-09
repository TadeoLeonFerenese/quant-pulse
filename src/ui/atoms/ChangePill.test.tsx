import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { ChangePill } from './ChangePill';

describe('ChangePill', () => {
  it('renders positive change in emerald with explicit plus sign', () => {
    const { container } = render(<ChangePill pct={2.377} />);
    expect(screen.getByText('+2.38%')).toBeInTheDocument();
    expect(container.firstElementChild).toHaveAttribute('data-direction', 'up');
  });

  it('renders negative change in rose', () => {
    const { container } = render(<ChangePill pct={-2.4} />);
    expect(screen.getByText('-2.40%')).toBeInTheDocument();
    expect(container.firstElementChild).toHaveAttribute('data-direction', 'down');
  });

  it('treats tiny moves as flat and renders nothing for null/NaN', () => {
    const { container, rerender } = render(<ChangePill pct={0.001} />);
    expect(container.firstElementChild).toHaveAttribute('data-direction', 'flat');

    rerender(<ChangePill pct={null} />);
    expect(container.firstElementChild).toBeNull();

    rerender(<ChangePill pct={Number.NaN} />);
    expect(container.firstElementChild).toBeNull();
  });
});
