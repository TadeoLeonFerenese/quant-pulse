import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useCryptoStore } from '@/application/stores/useCryptoStore';
import { useIntegrityStore } from '@/application/stores/useIntegrityStore';
import { useInvestmentsStore } from '@/application/stores/useInvestmentsStore';
import { useMacroStore } from '@/application/stores/useMacroStore';
import { usePixStore } from '@/application/stores/usePixStore';
import { STALE_THRESHOLD_MS } from '@/domain/integrity/freshness';
import { InMemorySnapshotCache } from '@/infrastructure/cache/inMemoryCache';
import { createSafeFetcher } from '@/infrastructure/http/safeFetch';
import { DashboardContainer } from './DashboardContainer';

const dolarPayload = [
  {
    moneda: 'USD',
    casa: 'bolsa',
    nombre: 'Bolsa',
    compra: 1180,
    venta: 1200,
    fechaActualizacion: '2026-11-26T15:00:00.000Z',
  },
  {
    moneda: 'USD',
    casa: 'contadoconliqui',
    nombre: 'CCL',
    compra: 1200,
    venta: 1220,
    fechaActualizacion: '2026-11-26T15:00:00.000Z',
  },
  {
    moneda: 'USD',
    casa: 'blue',
    nombre: 'Blue',
    compra: 1240,
    venta: 1260,
    fechaActualizacion: '2026-11-26T15:00:00.000Z',
  },
  {
    moneda: 'USD',
    casa: 'cripto',
    nombre: 'Cripto',
    compra: 1215,
    venta: 1236,
    fechaActualizacion: '2026-11-26T15:00:00.000Z',
  },
];

const pixPayload = {
  fiwind: {
    isPix: true,
    stale: false,
    quotes: [
      { symbol: 'BRLARS', buy: 215.4 },
      { symbol: 'BRLUSDT', buy: 0.188 },
    ],
    url: 'https://fiwind.io',
  },
  belo: {
    isPix: true,
    stale: false,
    quotes: [
      { symbol: 'BRLARS', buy: 218.0 },
      { symbol: 'BRLUSDT', buy: 0.191 },
    ],
    url: 'https://belo.app',
  },
  lemon: {
    isPix: true,
    stale: false,
    quotes: [
      { symbol: 'BRLARS', buy: 221.0 },
      { symbol: 'BRLUSDT', buy: 0.193 },
    ],
    url: 'https://lemon.me',
  },
  takenos: {
    isPix: true,
    stale: false,
    quotes: [
      { symbol: 'BRLARS', buy: 223.0 },
      { symbol: 'BRLUSDT', buy: 0.195 },
    ],
    url: 'https://takenos.com',
  },
};

const makeKline = (close: string, idx: number) => [
  1_700_000_000_000 + idx * 86_400_000,
  close,
  close,
  close,
  close,
  '1000',
  1_700_000_000_000 + (idx + 1) * 86_400_000,
  '1000',
  10,
  '500',
  '500',
  '0',
];

function createStubFetch(options: { readonly failPix?: boolean } = {}): typeof fetch {
  return vi.fn<typeof fetch>((input) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    if (url.startsWith('https://dolarapi.com/v1/dolares')) {
      return Promise.resolve(new Response(JSON.stringify(dolarPayload), { status: 200 }));
    }
    if (url.startsWith('https://api.comparapix.ar/quotes')) {
      if (options.failPix) {
        return Promise.reject(new TypeError('CORS blocked'));
      }
      return Promise.resolve(new Response(JSON.stringify(pixPayload), { status: 200 }));
    }
    if (url.includes('/fapi/v1/premiumIndex?symbol=')) {
      const symbol = new URL(url).searchParams.get('symbol') ?? 'BTCUSDT';
      return Promise.resolve(
        new Response(
          JSON.stringify({
            symbol,
            markPrice: symbol === 'ADAUSDT' ? '0.62' : '50000',
            lastFundingRate: '0.0001',
            time: 1_700_000_000_000,
          }),
          { status: 200 },
        ),
      );
    }
    if (url.includes('/fapi/v1/openInterest?symbol=')) {
      const symbol = new URL(url).searchParams.get('symbol') ?? 'BTCUSDT';
      return Promise.resolve(
        new Response(JSON.stringify({ symbol, openInterest: '150000', time: 1_700_000_000_000 }), {
          status: 200,
        }),
      );
    }
    if (url.includes('/api/v3/klines?symbol=')) {
      const klines = Array.from({ length: 25 }, (_, i) =>
        makeKline((0.55 + i * 0.005).toFixed(4), i),
      );
      return Promise.resolve(new Response(JSON.stringify(klines), { status: 200 }));
    }
    if (url === 'https://api.argentinadatos.com/v1/finanzas/tasas/plazoFijo') {
      return Promise.resolve(
        new Response(JSON.stringify([{ entidad: 'Banco VOII', tnaClientes: 42 }]), { status: 200 }),
      );
    }
    if (url === 'https://data912.com/live/arg_cedears') {
      return Promise.resolve(
        new Response(
          JSON.stringify([
            { symbol: 'NVDA', px_bid: 18480, px_ask: 18520, c: 18500, pct_change: -2.2 },
            { symbol: 'SONY', px_bid: 11980, px_ask: 12020, c: 12000, pct_change: 1.4 },
          ]),
          { status: 200 },
        ),
      );
    }
    if (url === 'https://data912.com/live/arg_bonds') {
      return Promise.resolve(
        new Response(
          JSON.stringify([
            { symbol: 'AL30', px_bid: 84900, px_ask: 85100, c: 85000, pct_change: 0.4 },
          ]),
          { status: 200 },
        ),
      );
    }
    if (url.startsWith('https://api.alternative.me/fng/')) {
      return Promise.resolve(
        new Response(
          JSON.stringify({
            data: [
              { value: '32', timestamp: '1765324800' },
              { value: '29', timestamp: '1765238400' },
            ],
          }),
          { status: 200 },
        ),
      );
    }
    return Promise.resolve(new Response('Not found', { status: 404 }));
  });
}

describe('DashboardContainer', () => {
  beforeEach(() => {
    useIntegrityStore.getState().reset();
    useMacroStore.getState().reset();
    useInvestmentsStore.getState().reset();
    useCryptoStore.getState().reset();
    usePixStore.getState().reset();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('mounts cleanly without error flash, auto-refreshes into FRESH state, switches 4 tabs and simulator modal preserving state, and passes anti-pattern audit', async () => {
    const user = userEvent.setup();
    const cache = new InMemorySnapshotCache();
    const fetcher = createSafeFetcher(createStubFetch());

    const { container } = render(
      <DashboardContainer
        fetcher={fetcher}
        cache={cache}
        now={() => Date.UTC(2026, 10, 26, 15, 0, 0)}
      />,
    );

    // No red error banner during initial sync
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();

    // Wait for initial live refresh to complete -> FRESH
    await waitFor(() => {
      expect(screen.getByRole('status')).toHaveAttribute('data-status', 'FRESH');
    });

    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(container.innerHTML).not.toContain('w-screen');
    expect(container.innerHTML).not.toContain('100vw');
    expect(container.innerHTML).not.toContain('backdrop-blur-xl');
    expect(container.innerHTML).not.toContain('min-h-[');
    expect(container.textContent).not.toMatch(/[\u{1F300}-\u{1FAFF}]/u);

    // Single-row 4-tab navigation (Dólares active by default) + floating Simular pill visible ONLY on Dólares
    expect(screen.getByRole('tab', { name: 'Dólares' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('button', { name: 'Abrir simulador' })).toBeInTheDocument();

    // Switch to Inversiones tab -> Plazo Fijo, NVDA, SONY, AL30 (no Simular pill)
    await user.click(screen.getByRole('tab', { name: 'Inversiones' }));
    expect(screen.getByRole('tab', { name: 'Inversiones' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    expect(screen.queryByRole('button', { name: 'Abrir simulador' })).not.toBeInTheDocument();
    expect(screen.getByText('Banco VOII')).toBeInTheDocument();
    expect(screen.getByText('NVDA')).toBeInTheDocument();
    expect(screen.getByText('SONY')).toBeInTheDocument();

    // Switch to Cripto tab (no Simular pill) -> Fear & Greed thermometer + Seguimiento tab visible
    await user.click(screen.getByRole('tab', { name: 'Cripto' }));
    expect(screen.getByRole('tab', { name: 'Cripto' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.queryByRole('button', { name: 'Abrir simulador' })).not.toBeInTheDocument();
    expect(screen.getByText('Semáforo Cripto')).toBeInTheDocument();
    expect(screen.getByText('Termómetro Miedo y Codicia')).toBeInTheDocument();
    expect(screen.getByText('32')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Seguimiento/i })).toBeInTheDocument();

    // Switch to PIX tab (no Simular pill)
    await user.click(screen.getByRole('tab', { name: 'PIX' }));
    expect(screen.getByRole('tab', { name: 'PIX' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.queryByRole('button', { name: 'Abrir simulador' })).not.toBeInTheDocument();
    expect(screen.getByText('Más barato hoy: Fiwind')).toBeInTheDocument();

    // Return to Dólares -> Open Simulador modal, edit devaluation to 10%, close and reopen -> state preserved
    await user.click(screen.getByRole('tab', { name: 'Dólares' }));
    await user.click(screen.getByRole('button', { name: 'Abrir simulador' }));
    expect(screen.getByRole('dialog', { name: 'Simulador ¿Tasa o Dólar?' })).toBeInTheDocument();
    expect(screen.getByText('Conviene Tasa')).toBeInTheDocument();
    const devalInput = screen.getByLabelText(/Devaluación esperada/i);
    await user.clear(devalInput);
    await user.type(devalInput, '10');
    expect(screen.getByText('Conviene Dólar')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Cerrar' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Abrir simulador' }));
    expect(screen.getByText('Conviene Dólar')).toBeInTheDocument();
  }, 10_000);

  it('isolates ComparaPix failure to PIX fail-closed while keeping FRESH Macro & Crypto active', async () => {
    const user = userEvent.setup();
    const cache = new InMemorySnapshotCache();
    const fetcher = createSafeFetcher(createStubFetch({ failPix: true }));

    render(
      <DashboardContainer
        fetcher={fetcher}
        cache={cache}
        now={() => Date.UTC(2026, 10, 26, 15, 0, 0)}
      />,
    );

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent('PIX');
    });

    // Header badge surfaces worst degraded status with Parcial label since Macro & Crypto are FRESH
    const headerStatus = screen.getByRole('status');
    expect(headerStatus).toHaveAttribute('data-status', 'OFFLINE_EMPTY');
    expect(headerStatus).toHaveTextContent('Parcial');

    // Macro & Crypto remain active (NOT blocked)
    expect(screen.queryByText('Bloqueado por integridad')).not.toBeInTheDocument();
    expect(screen.getByText('MEP')).toBeInTheDocument();

    // PIX tab is locked fail-closed
    await user.click(screen.getByRole('tab', { name: 'PIX' }));
    expect(screen.getByText('Bloqueado por integridad')).toBeInTheDocument();
    expect(screen.queryByText(/Más barato hoy/i)).not.toBeInTheDocument();
  });

  it('manages watchlist via modal (add triggers refresh, remove cleans up integrity source) and auto-locks STALE after 10 minutes', async () => {
    const user = userEvent.setup();
    const cache = new InMemorySnapshotCache();
    const fetcher = createSafeFetcher(createStubFetch());
    let nowMs = Date.UTC(2026, 10, 26, 15, 0, 0);

    render(<DashboardContainer fetcher={fetcher} cache={cache} now={() => nowMs} />);

    await waitFor(() => {
      expect(screen.getByRole('status')).toHaveAttribute('data-status', 'FRESH');
    });

    // Switch to Cripto tab -> Open modal, add AVAX, then remove AVAX -> verify integrity store cleanup
    await user.click(screen.getByRole('tab', { name: 'Cripto' }));
    await user.click(screen.getByRole('button', { name: 'Gestionar' }));
    await user.type(screen.getByLabelText(/Símbolo/i), 'avax');
    await user.click(screen.getByRole('button', { name: 'Agregar' }));

    await waitFor(() => {
      expect(useIntegrityStore.getState().sources['crypto:AVAX']?.status).toBe('FRESH');
    });

    await user.click(screen.getByRole('button', { name: 'Quitar AVAX' }));
    expect(useCryptoStore.getState().watchlist).not.toContain('AVAX');
    expect(useIntegrityStore.getState().sources['crypto:AVAX']).toBeUndefined();

    // Close modal
    await user.click(screen.getByRole('button', { name: 'Cerrar' }));

    // Simulate >10 minutes elapsed and freshness tick
    act(() => {
      nowMs += STALE_THRESHOLD_MS + 1_000;
      useIntegrityStore.getState().refreshFreshness(nowMs);
    });

    expect(screen.getByRole('status')).toHaveAttribute('data-status', 'STALE');
    expect(screen.getAllByText('Bloqueado').length).toBeGreaterThan(0);

    await user.click(screen.getByRole('tab', { name: 'Dólares' }));
    expect(screen.getByText('Bloqueado por integridad')).toBeInTheDocument();
  });
});
