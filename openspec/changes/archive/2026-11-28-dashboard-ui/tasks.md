# Tasks: Mobile-First Quantitative Dashboard UI + PIX Comparator (`dashboard-ui` — Strict TDD)

## Phase 1: Infrastructure, Pure Domain Math & PIX Core (RED → GREEN → REFACTOR)

- [x] 1.1 Create feature branch `feat/dashboard-ui` from `main`.
- [x] 1.2 **RED → GREEN (PIX Pure Math)**: Write `src/domain/math/pixArbitrage.test.ts` covering `rankPixProviders` for `ARS` and `USDT` (filtering `isPix === true` and `finite > 0`, ascending order, deterministic alphabetical slug tie-breaking, `cheapest`, `mostExpensive`, `averageRate`, `savingsVsAveragePct`, `savingsVsWorstPct`, `diffFromCheapestPct`, single-provider 0% savings, `NO_QUOTES`, rejecting `NaN`/`Infinity`/`<= 0`); implement `src/domain/math/pixArbitrage.ts` (100/100/100/100% coverage) and `src/domain/pix/types.ts`.
- [x] 1.3 **RED → GREEN (Macro & Crypto Math Extensions)**: Add tests in `src/domain/math/macroArbitrage.test.ts` for `buildCarryTradeInput` & `simulateCarryTrade` (ARS/USD, TNA/TEA, devaluation, friction, invalid inputs) and in `src/domain/math/cryptoRisk.test.ts` for `deriveRollingUpsideTarget` (pullback, extended at high, empty/invalid); implement both (100/100/100/100% coverage) and reorder `DEFAULT_CRYPTO_WATCHLIST` in `src/domain/crypto/types.ts` to `['BTC', 'ETH', 'ADA', 'SOL', 'BNB', 'XRP', 'LINK']`.
- [x] 1.4 **RED → GREEN (ComparaPix Public Feed Adapter)**: Write `src/infrastructure/feeds/comparaPixClient.test.ts` covering valid dictionary parsing via `createSafeFetcher` (`https://api.comparapix.ar/quotes`, zero API keys), optional/nullable currency fields, strict `https://` URL sanitization (dropping `http://` & `javascript:`), slug-to-display-name formatting, and `INVALID_PAYLOAD` when zero valid `isPix` entries exist; implement `src/infrastructure/feeds/comparaPixClient.ts`.
- [x] 1.5 **RED → GREEN (Core 3 Multi-Endpoint Integrity, PIX Evaluator & Stores)**:
  - Extend `src/application/integrity/fetchWithIntegrity.ts` (+ `.test.ts`) with `runWithIntegrity<T>`.
  - Extend `src/application/stores/useIntegrityStore.ts` (+ `.test.ts`) with `removeSource`, `selectCanRecommendSource` (domain-scoped isolation), and `selectGlobalIntegritySummary` (worst-case severity, oldest timestamp, `degradedSourceIds`).
  - Write tests & implement `src/application/pix/evaluatePixSignal.ts` (`BEST_RATE`, `NO_DATA`, `BLOCKED`) and `src/application/stores/usePixStore.ts` (`providers`, `currency`, `selectPixEvaluation`).
- [x] 1.6 **RED → GREEN (Live Market Orchestrator)**: Write `src/application/dashboard/refreshMarketData.test.ts` covering parallel refresh of DolarApi (`macro:dolarapi`), Binance (`crypto:<SYMBOL>`), and ComparaPix (`pix:comparapix`) through `runWithIntegrity`, partial failure domain isolation, outlier `>4σ` rejection preserving cache, OI delta calculation, spread history append, and targeted `refreshCryptoSymbol`; implement `src/application/dashboard/refreshMarketData.ts`.

## Phase 2: Atomic Design Primitives & Molecules (RED → GREEN → REFACTOR)

- [x] 2.1 **RED → GREEN (Responsive Hook)**: Write `src/ui/hooks/useMediaQuery.test.ts` (mobile-first `false` fallback, `min-width: 768px` match, listener cleanup); implement `src/ui/hooks/useMediaQuery.ts`.
- [x] 2.2 **RED → GREEN (Atoms)**: Write `src/ui/atoms/atoms.test.tsx` verifying uniform heights (`h-9`/`h-10`, `px-3`), semantic variants (`bg-emerald-600`, `bg-rose-600`), strictly non-interactive `StatusPill` (`<span>`, zero button role, zero emojis), and centered `ChevronDown` on `FormSelect`; implement `Button.tsx`, `StatusPill.tsx`, `FormInput.tsx`, and `FormSelect.tsx` in `src/ui/atoms/`.
- [x] 2.3 **RED → GREEN (Accessible ModalDialog & Molecules)**: Write `src/ui/molecules/ModalDialog.test.tsx` verifying `role="dialog"`, `aria-modal="true"`, `w-full max-w-md` (zero `w-screen`/`100vw`/`backdrop-blur-xl`), close on outside `mousedown`, close on `Escape`, and inside-click preservation; implement `ModalDialog.tsx`, `DashboardHeader.tsx`, `FailClosedBanner.tsx`, `DashboardTabs.tsx` (single-row `Semáforos` | `PIX` | `Simulador`), `QuoteChip.tsx`, `CryptoAssetRow.tsx`, and `PixProviderRow.tsx` (optional `https://` link with `target="_blank" rel="noopener noreferrer"`).

## Phase 3: Domain Organisms & Stateful Dashboard Container (RED → GREEN → REFACTOR)

- [x] 3.1 **RED → GREEN (MacroTrafficLightCard)**: Write `src/ui/organisms/MacroTrafficLightCard.test.tsx` covering `OPPORTUNITY`, `CAUTION`, `NEUTRAL`, `BLOCKED`, 4 FX quotes (`MEP`, `CCL`, `BLUE`, `CRIPTO`), spreads, `|Z| > 2.0` alert + reversion probability, `INSUFFICIENT_HISTORY`, and 30d/90d toggle; implement `src/ui/organisms/MacroTrafficLightCard.tsx`.
- [x] 3.2 **RED → GREEN (CryptoWatchlistSection & WatchlistModal)**: Write `src/ui/organisms/CryptoWatchlistSection.test.tsx` (mobile max 3 items incl. `ADA` + `Ver más / Ver menos`, desktop max 10 items, funding/OI squeeze pill, VaR 95/99, `R:R > 2.5:1`, per-asset `BLOCKED`) and `src/ui/organisms/WatchlistModal.test.tsx` (add normalized symbol, invalid/duplicate rejection, remove symbol, `bg-emerald-600`/`bg-rose-600`, `mousedown` + `Escape` close); implement both organisms.
- [x] 3.3 **RED → GREEN (PixBestRateCard)**: Write `src/ui/organisms/PixBestRateCard.test.tsx` covering `"Más barato hoy: <Proveedor>"`, `ARS` / `USDT` currency toggle, savings `% vs promedio`, adaptive pagination (max 3 on mobile with `Ver más / Ver menos`, up to 10 on desktop), `https://`-only links with `target="_blank" rel="noopener noreferrer"`, `NO_DATA` empty state, and strict fail-closed `BLOCKED` lock; implement `src/ui/organisms/PixBestRateCard.tsx`.
- [x] 3.4 **RED → GREEN (CarryTradeSimulatorCard)**: Write `src/ui/organisms/CarryTradeSimulatorCard.test.tsx` covering ARS & USD capital, TNA/TEA, live devaluation flip (`Conviene Tasa` ↔ `Conviene Dólar`), break-even USD rate, invalid inputs without `NaN`, and strict fail-closed `BLOCKED` verdict when `macro:dolarapi` is not `FRESH`; implement `src/ui/organisms/CarryTradeSimulatorCard.tsx` using `simulateCarryTrade`.
- [x] 3.5 **RED → GREEN (DashboardContainer & App Root)**: Write `src/ui/containers/DashboardContainer.test.tsx` covering initial fail-closed state, automatic mount refresh unlocking `FRESH` recommendations, **ComparaPix-only failure locking PIX without breaking fresh Macro/Crypto**, Macro outlier/stale (`>10m` freshness tick) locking Macro & Simulator, manual refresh, 3-tab switching (`Semáforos` | `PIX` | `Simulador`), watchlist add/remove syncing `useIntegrityStore.removeSource`, and zero anti-pattern classes (`w-screen`, `100vw`, `backdrop-blur-xl`, emojis). Implement `src/ui/containers/DashboardContainer.tsx`, wire `src/App.tsx`, and update `src/App.test.tsx`.

## Phase 4: Full Verification & Quality Gates

- [x] 4.1 Run every project validation gate (NEVER `npm run build`):
  - `npm run typecheck`
  - `npm run test`
  - `npm run test:coverage` (verify 100/100/100/100% on `src/domain/math/**` including `pixArbitrage.ts`)
  - `npm run lint` (`--max-warnings 0`)
  - `npm run format:check`
- [x] 4.2 Audit every scenario in `openspec/changes/dashboard-ui/specs/dashboard-ui/spec.md` against passing test evidence and `AGENT.md` rules.
