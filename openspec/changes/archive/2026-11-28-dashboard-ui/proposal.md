# Proposal: Mobile-First Quantitative Dashboard UI + PIX Comparator (`dashboard-ui`)

## Intent
Connect Quant-Pulse's three tested engines (Core 1 Macro Arbitrage, Core 2 Crypto Regime & VaR, Core 3 Fail-Closed Data Integrity) **and** a live **PIX Rate Comparator** (ComparaPix public API) into a production-ready, Mobile-First (`100dvh`) analytical dashboard. Above the fold in under 3 seconds, an investor can answer **"¿Conviene tasa o dólar?"**, **"¿Crypto está en zona de compra o sobrecalentada?"** (with **ADA** immediately visible), **"¿Dónde está el PIX más barato hoy?"** across Argentine wallets/exchanges, and simulate Carry Trade / Rulo returns in ARS or USD — strictly fail-closed per domain whenever data integrity is compromised.

## Scope

### In Scope
- **Pure Domain Math Extensions (100/100/100/100% coverage in `src/domain/math/**`)**:
  - `src/domain/math/pixArbitrage.ts` *(new)*: pure `rankPixProviders(providers, currency: 'ARS' | 'USDT')` filtering `isPix === true` and `finite > 0`, ascending sort with alphabetical slug tie-breaker, computing `cheapest`, `mostExpensive`, `averageRate`, `savingsVsAveragePct`, `savingsVsWorstPct`, per-provider `diffFromCheapestPct`, and `NO_QUOTES` empty state.
  - `src/domain/math/macroArbitrage.ts`: add pure `buildCarryTradeInput` and `simulateCarryTrade` (ARS/USD capital conversion + expected devaluation `%` + fee/slippage `%` delegating directly to `calculateNetCarryTrade`, zero formula duplication).
  - `src/domain/math/cryptoRisk.ts`: add pure `deriveRollingUpsideTarget(dailyCloses, currentPrice)` (30-day rolling resistance high for deterministic `R:R > 2.5:1` evaluation).
  - `src/domain/crypto/types.ts`: place `ADA` in the first 3 entries of `DEFAULT_CRYPTO_WATCHLIST` (`['BTC', 'ETH', 'ADA', 'SOL', 'BNB', 'XRP', 'LINK']`) so `ADA` is visible immediately under mobile's 3-item initial pagination.
- **PIX Domain, Feed Adapter & Store**:
  - `src/domain/pix/types.ts` *(new)*: closed types `PixProviderQuote`, `PixSignalLevel`, `PixSignalEvaluation`.
  - `src/infrastructure/feeds/comparaPixClient.ts` *(new)*: public HTTPS adapter (`GET https://api.comparapix.ar/quotes`, zero API keys) via Core 3 `safeFetch` (3s timeout + defensive `z.record(...)` schema accepting optional/nullable currency fields and sanitizing `https://`-only URLs).
  - `src/application/pix/evaluatePixSignal.ts` *(new)*: fail-closed evaluator forcing `BLOCKED` whenever `pix:comparapix` is not `FRESH`.
  - `src/application/stores/usePixStore.ts` *(new)*: atomic Zustand store (`providers`, `currency: 'ARS' | 'USDT'`, `setProviders`, `setCurrency`, `reset`) + pure selector `selectPixEvaluation`.
- **Core 3 Multi-Endpoint Integrity & Domain-Scoped Fail-Closed Isolation**:
  - `src/application/integrity/fetchWithIntegrity.ts`: export `runWithIntegrity<T>` so DolarApi (`macro:dolarapi`), Binance (`crypto:<SYMBOL>`), and ComparaPix (`pix:comparapix`) share the exact same Core 3 outlier guard (`>4σ` in `<1s`), `IndexedDbSnapshotCache` SWR fallback, and fail-closed state machine.
  - `src/application/stores/useIntegrityStore.ts`: add `removeSource(sourceId)`, pure `selectCanRecommendSource(state, sourceId)` (domain-scoped fail-closed isolation so a ComparaPix outage blocks PIX without breaking healthy Macro/Crypto, and vice versa), and pure `selectGlobalIntegritySummary(state)` (worst-case severity + oldest timestamp + `degradedSources` for the header `IntegrityBadge` and banner).
- **Live Market Data Orchestrator (`src/application/dashboard/refreshMarketData.ts`)**:
  - Dependency-injected orchestrator fetching DolarApi, Binance watchlist, and ComparaPix in parallel via `runWithIntegrity`, updating `useIntegrityStore`, `useMacroStore`, `useCryptoStore`, and `usePixStore`.
- **Atomic Design UI (`src/ui/`) — Zero New npm Dependencies**:
  - `src/ui/atoms/`: `Button` (closed variants incl. `success` `bg-emerald-600`, `danger` `bg-rose-600`, `h-9`/`h-10`), `StatusPill` (strictly non-interactive `<span>`), `FormInput` (`h-10 px-3`), `FormSelect` (`h-10 px-3` with centered Lucide `ChevronDown`), reusing existing `IntegrityBadge`.
  - `src/ui/molecules/`: `DashboardHeader`, `FailClosedBanner`, `DashboardTabs` (single-row 3-tab bar: `Semáforos` | `PIX` | `Simulador`, zero wrap at 360px), `QuoteChip`, `CryptoAssetRow`, `PixProviderRow` (optional `https://`-only link with `target="_blank" rel="noopener noreferrer"`), `ModalDialog` (`w-full max-w-md`, zero clipping, zero `backdrop-blur-xl`, click-outside `mousedown` + `Escape`).
  - `src/ui/organisms/`: `MacroTrafficLightCard`, `CryptoWatchlistSection` (adaptive 3/10 pagination + ADA visible), `WatchlistModal`, `PixBestRateCard` ("Más barato hoy: `<Proveedor>`", `ARS`/`USDT` toggle, ahorro `% vs promedio`, adaptive 3/10 pagination, fail-closed `BLOCKED` lock), `CarryTradeSimulatorCard` (real-time ARS/USD simulator, fail-closed lock).
  - `src/ui/containers/`: `DashboardContainer` mounted by `src/App.tsx`.

### Out of Scope
- Conversational Quant Assistant / LLM integration (separate future change).
- Interactive canvas/SVG financial charts (deferred to prevent bundle bloat & GPU thrashing).
- Android Capacitor native project scaffolding & GitHub Actions APK pipeline (`android-ci-build`).
- Private API keys, wallets, custody, or order/transfer execution (permanently forbidden by `AGENT.md`).

## Capabilities

### New Capabilities
- `dashboard-ui`: Mobile-First (`100dvh`) analytical dashboard integrating live DolarApi, Binance, and ComparaPix feeds through Core 3 fail-closed integrity; Macro Traffic Light; multi-asset Crypto Watchlist Traffic Light (incl. ADA, adaptive 3/10 pagination, accessible modal); **PIX Rate Comparator** (cheapest wallet/exchange in ARS or USDT, savings vs average/worst, adaptive 3/10 pagination, secure external links); and real-time ARS/USD Carry Trade / Rulo Simulator.

### Modified Capabilities
- `data-integrity` (additive): expose `runWithIntegrity`, `removeSource`, `selectCanRecommendSource` (domain-scoped isolation), and `selectGlobalIntegritySummary`.
- `macro-arbitrage` (additive): pure `buildCarryTradeInput` and `simulateCarryTrade` adapter over `calculateNetCarryTrade`.
- `crypto-regime` (additive): pure `deriveRollingUpsideTarget` and top-3 mobile ordering for `ADA` in `DEFAULT_CRYPTO_WATCHLIST`.

## Approach
Inside-out **Strict TDD (Red → Green → Refactor)** preserving hexagonal boundaries (`domain` → `application` → `infrastructure`/`ui`). Pure domain math modules (`pixArbitrage.ts`, `macroArbitrage.ts`, `cryptoRisk.ts`) achieve 100/100/100/100% coverage first, followed by ComparaPix Zod adapter & Core 3 extensions, orchestrator integration tests, pure Atomic Design presentational components tested with React Testing Library, and full container integration tests verifying domain-scoped fail-closed isolation, adaptive 3/10 pagination (Crypto & PIX), modal accessibility (`mousedown` + `Escape`), secure `https://` links, and real-time simulator accuracy.

## Affected Areas
| Area | Impact | Description |
|---|---|---|
| `src/domain/math/pixArbitrage.ts` (+ `.test.ts`) | New | Pure PIX provider ranking, cheapest/worst/avg & savings math (100% cov) |
| `src/domain/math/macroArbitrage.ts` (+ `.test.ts`) | Modify | Add `buildCarryTradeInput` & `simulateCarryTrade` (100% cov) |
| `src/domain/math/cryptoRisk.ts` (+ `.test.ts`) | Modify | Add `deriveRollingUpsideTarget` (100% cov) |
| `src/domain/pix/types.ts` | New | Closed PIX provider quote & signal contracts |
| `src/domain/crypto/types.ts` | Modify | Place `ADA` within top 3 of `DEFAULT_CRYPTO_WATCHLIST` |
| `src/infrastructure/feeds/comparaPixClient.ts` (+ `.test.ts`) | New | Public ComparaPix HTTPS + Zod client (zero API keys, `https://` URL sanitization) |
| `src/application/integrity/fetchWithIntegrity.ts` (+ `.test.ts`) | Modify | Export `runWithIntegrity` for multi-endpoint & custom feeds |
| `src/application/stores/useIntegrityStore.ts` (+ `.test.ts`) | Modify | Add `removeSource`, `selectCanRecommendSource`, `selectGlobalIntegritySummary` |
| `src/application/pix/evaluatePixSignal.ts` (+ `.test.ts`) | New | Fail-closed PIX signal evaluator |
| `src/application/stores/usePixStore.ts` (+ `.test.ts`) | New | Atomic PIX Zustand store (`ARS`/`USDT` + providers) + pure selector |
| `src/application/dashboard/refreshMarketData.ts` (+ `.test.ts`) | New | Live DolarApi + Binance + ComparaPix orchestrator through Core 3 |
| `src/ui/hooks/useMediaQuery.ts` (+ `.test.ts`) | New | Safe responsive breakpoint hook (`min-width: 768px`) |
| `src/ui/atoms/{Button,StatusPill,FormInput,FormSelect}.tsx` | New | Atomic primitives (4px/8px, `h-9`/`h-10`, zero false affordance) |
| `src/ui/molecules/{DashboardHeader,FailClosedBanner,DashboardTabs,QuoteChip,CryptoAssetRow,PixProviderRow,ModalDialog}.tsx` | New | Composed pure molecules (3-tab bar, secure PIX links, accessible modal) |
| `src/ui/organisms/{MacroTrafficLightCard,CryptoWatchlistSection,WatchlistModal,PixBestRateCard,CarryTradeSimulatorCard}.tsx` | New | Pure domain organisms with adaptive 3/10 pagination & simulator |
| `src/ui/containers/DashboardContainer.tsx` (+ `.test.tsx`) | New | Stateful container integrating all 4 stores, polling, and pure UI |
| `src/App.tsx` (+ `src/App.test.tsx`) | Modify | Mount `DashboardContainer` and update shell integration test |

## Risks
| Risk | Likelihood | Mitigation |
|---|---|---|
| ComparaPix CORS failure or timeout in desktop browser | Med | Domain-scoped fail-closed isolation (`selectCanRecommendSource('pix:comparapix')`): PIX shows `BLOCKED` + last cached snapshot while Macro & Crypto keep working; global header badge surfaces degradation |
| ComparaPix returns null/missing rates or non-HTTPS URLs | Med | Defensive Zod parsing (`optional/nullable` rates, `isPix === true` filtering in pure math, strict `https:` URL whitelist) |
| Tab wrapping on 360px screens with 3 tabs | Low | Compact `grid-cols-3` tablist (`Semáforos` \| `PIX` \| `Simulador`), `h-9`, `px-2`, `whitespace-nowrap` |
| Mobile viewport clipping or overflow in `100dvh` | Med | Strict `w-full max-w-md` on modals, `h-fit` on cards (zero `min-h-[...]`), `min-h-0 flex-1 overflow-y-auto` body |
| Duplicated math in UI (Carry or PIX) | Low | All math strictly in `src/domain/math/**` (100% coverage enforced by Vitest) |

## Rollback Plan
All work will be committed atomically on feature branch `feat/dashboard-ui` created from `main`. Every addition in `src/domain/**`, `src/infrastructure/feeds/comparaPixClient.ts`, and `src/application/**` is strictly additive and backwards-compatible (IndexedDB `snapshots` store stays at `DB_VERSION = 1`). Rolling back requires only reverting the merge commit (`git revert -m 1 <sha>`) or dropping branch `feat/dashboard-ui`.

## Dependencies
- Existing Core 1 (`macro-arbitrage-core`), Core 2 (`crypto-regime-core`), and Core 3 (`data-integrity-core`) on `main`.
- Public ComparaPix endpoint `https://api.comparapix.ar/quotes` (zero API keys, zero new npm packages).

## Success Criteria
- [ ] Strict TDD RED → GREEN → REFACTOR followed across all phases
- [ ] `src/domain/math/**` (including `pixArbitrage.ts`, `macroArbitrage.ts`, `cryptoRisk.ts`) achieves 100/100/100/100% coverage
- [ ] All quality gates pass with exit `0` (NEVER `npm run build`): `npm run typecheck`, `npm run test`, `npm run test:coverage`, `npm run lint`, `npm run format:check`
- [ ] Domain-scoped fail-closed isolation verified: a `pix:comparapix` failure blocks PIX without blocking fresh Macro/Crypto (and vice versa), while global `IntegrityBadge` (`HH:mm:ss`) surfaces worst-case degradation
- [ ] PIX Comparator verified: identifies cheapest provider (`ARS/BRL` & `USDT/BRL`), savings vs average/worst, adaptive 3/10 pagination (`Ver más / Ver menos`), and `https://`-only external links with `target="_blank" rel="noopener noreferrer"`
- [ ] Adaptive pagination verified on Crypto Watchlist: max 3 items initially on mobile (with `ADA` visible) + `Ver más / Ver menos`, up to 10 on desktop
- [ ] Watchlist modal verified: `w-full max-w-md` (zero `w-screen`/`100vw`/`backdrop-blur-xl`), closes via click-outside `mousedown` and `Escape`
- [ ] Zero false affordance, zero emoji+Lucide duplication, uniform `h-9`/`h-10` & 4px/8px symmetry
