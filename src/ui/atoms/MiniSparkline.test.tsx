import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { MiniSparkline } from './MiniSparkline';

describe('MiniSparkline', () => {
  it('renders an inline SVG polyline path with terminal dot and trend coloring', () => {
    const { container } = render(<MiniSparkline values={[100, 102, 101, 105, 108]} trend="up" />);

    const svg = container.querySelector('svg[data-sparkline="up"]');
    expect(svg).toBeInTheDocument();
    expect(svg?.querySelectorAll('path').length).toBe(2);
    expect(svg?.querySelector('circle')).toBeInTheDocument();
    expect(svg?.innerHTML).not.toContain('NaN');
  });

  it('handles flat series without division by zero or NaN coordinates', () => {
    const { container } = render(<MiniSparkline values={[50, 50, 50, 50]} trend="flat" />);

    const svg = container.querySelector('svg[data-sparkline="flat"]');
    expect(svg).toBeInTheDocument();
    expect(svg?.innerHTML).not.toContain('NaN');
  });

  it('returns null when fewer than 2 finite values are provided', () => {
    const { container } = render(<MiniSparkline values={[100]} />);
    expect(container.querySelector('svg')).not.toBeInTheDocument();

    const { container: nanContainer } = render(
      <MiniSparkline values={[Number.NaN, Number.POSITIVE_INFINITY]} />,
    );
    expect(nanContainer.querySelector('svg')).not.toBeInTheDocument();
  });
});
