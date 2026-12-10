import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import type { CryptoFearGreedSnapshot } from '@/domain/crypto/fearGreed';
import { FearGreedThermometer } from './FearGreedThermometer';

const sampleSnapshot: CryptoFearGreedSnapshot = {
  current: { value: 22, zone: 'EXTREME_FEAR', timestampMs: 1_765_324_800_000 },
  previousDay: { value: 28, zone: 'FEAR', timestampMs: 1_765_238_400_000 },
  lastWeek: { value: 46, zone: 'NEUTRAL', timestampMs: 1_764_720_000_000 },
  lastMonth: { value: 68, zone: 'GREED', timestampMs: 1_762_732_800_000 },
  history: [
    { value: 22, zone: 'EXTREME_FEAR', timestampMs: 1_765_324_800_000 },
    { value: 28, zone: 'FEAR', timestampMs: 1_765_238_400_000 },
    { value: 46, zone: 'NEUTRAL', timestampMs: 1_764_720_000_000 },
    { value: 68, zone: 'GREED', timestampMs: 1_762_732_800_000 },
  ],
  capturedAtMs: 1_765_330_000_000,
};

describe('FearGreedThermometer', () => {
  it('renders syncing state without errors while loading', () => {
    render(<FearGreedThermometer snapshot={null} isLoading />);
    expect(screen.getByText('Termómetro Miedo y Codicia')).toBeInTheDocument();
    expect(screen.getByText('Sincronizando...')).toBeInTheDocument();
  });

  it('displays score, zone label, marker position, and opens detail sheet on click', async () => {
    const user = userEvent.setup();
    const { container } = render(<FearGreedThermometer snapshot={sampleSnapshot} />);

    expect(screen.getByText('22')).toBeInTheDocument();
    expect(screen.getByText(/Miedo extremo/i)).toBeInTheDocument();
    expect(screen.getByText(/vs\. ayer -6 pts/i)).toBeInTheDocument();
    expect(screen.getByTestId('fear-greed-marker')).toHaveStyle({ left: '22%' });
    expect(container.textContent).not.toMatch(/[\u{1F300}-\u{1FAFF}]/u);

    await user.click(screen.getByRole('button', { name: /Ver detalle del Termómetro/i }));

    const dialog = screen.getByRole('dialog', { name: 'Termómetro Miedo y Codicia' });
    expect(dialog).toBeInTheDocument();
    expect(screen.getByText('22/100 · Miedo extremo')).toBeInTheDocument();
    expect(screen.getByText('28/100 · Miedo')).toBeInTheDocument();
    expect(screen.getByText('46/100 · Neutral')).toBeInTheDocument();
    expect(screen.getByText('68/100 · Codicia')).toBeInTheDocument();

    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('surfaces local cache fallback label when offline cached data is shown', () => {
    render(<FearGreedThermometer snapshot={{ ...sampleSnapshot, isCachedFallback: true }} />);
    expect(screen.getByText(/última lectura guardada en caché local/i)).toBeInTheDocument();
  });
});
