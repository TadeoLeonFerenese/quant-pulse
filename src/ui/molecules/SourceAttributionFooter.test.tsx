import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { SourceAttributionFooter } from './SourceAttributionFooter';

describe('SourceAttributionFooter', () => {
  const fixedUtcMs = Date.UTC(2026, 10, 26, 14, 5, 9);

  it('renders verified https:// source links, live status dot, and HH:mm:ss timestamp', () => {
    const { container } = render(
      <SourceAttributionFooter
        sources={[
          { name: 'ArgentinaDatos (BCRA)', url: 'https://argentinadatos.com' },
          { name: 'Data912 (BYMA)', url: 'https://data912.com' },
        ]}
        status="FRESH"
        capturedAtMs={fixedUtcMs}
        timeZone="UTC"
      />,
    );

    expect(screen.getByText(/Fuentes:/i)).toBeInTheDocument();
    const links = container.querySelectorAll('a[target="_blank"]');
    expect(links).toHaveLength(2);
    expect(links[0]).toHaveAttribute('href', 'https://argentinadatos.com');
    expect(links[0]).toHaveAttribute('rel', 'noopener noreferrer');
    expect(links[1]).toHaveAttribute('href', 'https://data912.com');
    expect(links[1]).toHaveAttribute('rel', 'noopener noreferrer');
    expect(screen.getByText('En vivo')).toBeInTheDocument();
    expect(screen.getByText('14:05:09')).toBeInTheDocument();
    expect(container.textContent).not.toMatch(/[\u{1F300}-\u{1FAFF}]/u);
  });

  it('shows neutral Sincronizando state during initial loading and omits unsafe URLs', () => {
    const { container } = render(
      <SourceAttributionFooter
        sources={[{ name: 'DolarApi', url: 'http://insecure.test' }]}
        status="OFFLINE_EMPTY"
        capturedAtMs={null}
        isSyncing
      />,
    );

    expect(screen.getByText(/Fuente:/i)).toBeInTheDocument();
    expect(screen.getByText('DolarApi')).toBeInTheDocument();
    expect(container.querySelector('a')).not.toBeInTheDocument();
    expect(screen.getByText('Sincronizando')).toBeInTheDocument();
  });
});
