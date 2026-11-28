# Design: Mobile-First Quantitative Dashboard UI + PIX Comparator (`dashboard-ui`)

## Technical Approach

Wire Quant-Pulse's three quantitative cores (`Core 1 Macro`, `Core 2 Crypto`, `Core 3 Integrity`) together with a new **PIX Rate Comparator** (`ComparaPix` public HTTPS feed + pure `pixArbitrage.ts` math) into a Mobile-First (`100dvh`) React 19 UI structured under strict **Atomic Design** (`atoms` → `molecules` → `organisms` → `containers`). All presentational components are pure and receive closed TypeScript contracts only; all Zustand subscriptions, live polling, and Core 3 IO orchestration live exclusively in `src/application/dashboard/` and `src/ui/containers/DashboardContainer.tsx`. Zero new npm dependencies are added.

## Architecture Decisions

| Topic | Options Considered | Tradeoff | Decision |
|---|---|---|---|
| Multi-endpoint & custom feed integrity | Export `runWithIntegrity<T>` in `fetchWithIntegrity.ts` vs custom wrappers per feed | Custom wrappers duplicate Core 3 outlier guard and SWR state machine | **Export `runWithIntegrity<T>`** and delegate `fetchWithIntegrity` to it (reused by DolarApi, Binance & ComparaPix) |
| Domain-scoped fail-closed isolation | Per-source `selectCanRecommendSource(state, sourceId)` + global worst-case `selectGlobalIntegritySummary(state)` vs global all-or-nothing lock | All-or-nothing lock lets a ComparaPix CORS failure wipe out healthy Macro & Crypto signals | **Domain-scoped fail-closed gating**: Macro ← `macro:dolarapi`, Crypto[S] ← `crypto:S`, PIX ← `pix:comparapix`; header `IntegrityBadge` & `FailClosedBanner` always surface worst-case degraded sources transparently |
| Removed crypto symbol cleanup | `useIntegrityStore.removeSource(sourceId)` on watchlist removal vs leaving orphan entries | Orphan failed custom symbol would permanently keep header `IntegrityBadge` degraded | **Call `removeSource('crypto:' + symbol)`** when removing a symbol from `useCryptoStore` |
| PIX ranking & savings math | Pure `src/domain/math/pixArbitrage.ts` (`rankPixProviders`, 100% cov) vs sorting/filtering in React | UI sorting escapes 100% math coverage and risks NaN/non-deterministic tie breaks | **Pure `pixArbitrage.ts`** filtering `isPix === true` + `finite > 0`, ascending sort with alphabetical slug tie-breaker |
| ComparaPix defensive schema & link safety | Defensive `z.record` with optional/nullable currency quotes + strict `https:` URL sanitizer vs strict required fields | Strict required fields would reject the entire API response if 1 wallet lacks `BRLUSDT` | **Defensive Zod record** + reject only if zero valid `isPix` entries remain; external links strictly `https://` + `target="_blank" rel="noopener noreferrer"` |
| Carry Trade ARS/USD simulator math | Pure `buildCarryTradeInput` + `simulateCarryTrade` in `src/domain/math/macroArbitrage.ts` vs inline conversion in React | Inline math duplicates conversion/validation in UI | **Pure domain adapter** in `macroArbitrage.ts` delegating to `calculateNetCarryTrade` (100% cov) |
| Crypto `targetUpsidePrice` derivation | Pure `deriveRollingUpsideTarget` (30d rolling high from `dailyCloses`) in `src/domain/math/cryptoRisk.ts` vs fixed `%` | Fixed `%` marks extended assets at 30d highs as viable | **Pure 30d rolling high** (`max(currentPrice, ...dailyCloses)`) in `cryptoRisk.ts` (100% cov) |
| Mobile `ADA` visibility under 3-item cap | Reorder `DEFAULT_CRYPTO_WATCHLIST` to `['BTC', 'ETH', 'ADA', 'SOL', 'BNB', 'XRP', 'LINK']` vs leaving `ADA` at index 3 | Leaving `ADA` at index 3 hides it behind `Ver más` on mobile | **Put `ADA` at index 2** so `BTC`, `ETH`, `ADA` are immediately visible on mobile |
| Adaptive pagination (Crypto & PIX) | Shared `useMediaQuery('(min-width: 768px)')` (`3` mobile / `10` desktop) + `Ver más / Ver menos` | CSS-only hiding keeps DOM mounted and complicates semantic tests | **`useMediaQuery` + `slice(0, limit)`** (`3` mobile, `10` desktop) on both Crypto Watchlist and PIX Ranking |
| Above-the-fold `100dvh` 3-tab navigation | Single-row 3-col `DashboardTabs` (`Semáforos` \| `PIX` \| `Simulador`, `h-9`, `whitespace-nowrap`) | 4+ stacked vertical sections break above-the-fold readability on mobile | **Single-row 3-tab bar**: `Semáforos` (Macro + Crypto), `PIX` (ComparaPix ranking), `Simulador` (Carry Trade) |
| Modal accessibility & anti-GPU thrashing | `ModalDialog` with `w-full max-w-md`, solid translucent overlay `bg-slate-950/80` (no `backdrop-blur-xl`), `mousedown` outside + `Escape` | `backdrop-blur-xl` causes GPU thrashing on Android WebView | **Solid translucent overlay + `mousedown` outside + `Escape`** |

## Sequence Diagrams

### 1. Live Startup / Manual Refresh & Domain-Scoped Fail-Closed Pipeline

```mermaid
sequenceDiagram
    participant UI as DashboardContainer
    participant Orch as refreshMarketData
    participant Int as runWithIntegrity (Core 3)
    participant Feeds as DolarApi / Binance / ComparaPix
    participant Cache as IndexedDbSnapshotCache
    participant Stores as Integrity / Macro / Crypto / Pix Stores

    UI->>Orch: refreshAllMarketData(deps)
    par Macro Feed (macro:dolarapi)
        Orch->>Int: runWithIntegrity("macro:dolarapi", fetchDolarApiQuotes)
        Int->>Feeds: GET dolarapi.com/v1/dolares (3s + Zod)
        Int->>Cache: set/get("macro:dolarapi")
        Int-->>Orch: SourceIntegrityState<FxQuoteMap>
        Orch->>Stores: recordOutcome + setQuotes + appendGapSample
    and Crypto Watchlist Feeds (crypto:BTC, crypto:ADA, ...)
        Orch->>Int: runWithIntegrity("crypto:ADA", fetchBinanceCryptoSnapshot)
        Int->>Feeds: GET premiumIndex + openInterest + klines (3s + Zod)
        Int->>Cache: set/get("crypto:ADA")
        Int-->>Orch: SourceIntegrityState<CryptoMarketSnapshot>
        Orch->>Stores: recordOutcome + setSnapshot
    and PIX Feed (pix:comparapix)
        Orch->>Int: runWithIntegrity("pix:comparapix", fetchComparaPixQuotes)
        Int->>Feeds: GET api.comparapix.ar/quotes (3s + Zod + https:// sanitize)
        Int->>Cache: set/get("pix:comparapix")
        Int-->>Orch: SourceIntegrityState<PixProviderQuote[]>
        Orch->>Stores: recordOutcome + setProviders
    end
    Stores-->>UI: selectGlobalIntegritySummary + selectCanRecommendSource(id)
    alt Any source degraded
        UI-->>UI: Header IntegrityBadge shows worst status + FailClosedBanner names degraded domain(s)
        UI-->>UI: Only degraded domain(s) force BLOCKED; healthy FRESH domains keep recommending
    else All sources FRESH
        UI-->>UI: Header IntegrityBadge FRESH + live Macro, Crypto, PIX & Simulator unlocked
    end
```

### 2. PIX Tab Currency Switch, Adaptive Pagination & Safe External Link

```mermaid
sequenceDiagram
    participant User
    participant Tabs as DashboardTabs
    participant PixCard as PixBestRateCard
    participant Math as rankPixProviders (domain/math)
    participant Store as usePixStore + useIntegrityStore

    User->>Tabs: Click "PIX"
    Tabs-->>PixCard: Active tab = "pix"
    Store-->>PixCard: evaluatePixSignal(providers, currency="ARS", canRecommend("pix:comparapix"))
    PixCard->>Math: rankPixProviders(providers, "ARS")
    Math-->>PixCard: cheapest (e.g. Fiwind), savingsVsAveragePct, ranked[]
    PixCard-->>User: Show "Más barato hoy: Fiwind" + top 3 rows (mobile) / top 10 (desktop)
    User->>PixCard: Toggle currency "USDT"
    PixCard->>Store: setCurrency("USDT")
    Store-->>PixCard: Re-rank by BRLUSDT rate
    User->>PixCard: Click "Ver más"
    PixCard-->>User: Expand full ranked list ("Ver menos", aria-expanded="true")
```

### 3. Watchlist Modal Lifecycle (Add/Remove + Accessible Close)

```mermaid
sequenceDiagram
    participant User
    participant Section as CryptoWatchlistSection
    participant Modal as WatchlistModal / ModalDialog
    participant Container as DashboardContainer
    participant Stores as CryptoStore + IntegrityStore

    User->>Section: Click "Gestionar"
    Section->>Container: onOpenWatchlistModal()
    Container->>Modal: isOpen = true (w-full max-w-md)
    User->>Modal: Type "avax" + click "Agregar" (bg-emerald-600)
    Modal->>Container: onAddSymbol("AVAX")
    Container->>Stores: useCryptoStore.addSymbol("AVAX")
    Container->>Container: refreshCryptoSymbol("AVAX", deps)
    User->>Modal: Click "Quitar" (bg-rose-600) on "AVAX"
    Modal->>Container: onRemoveSymbol("AVAX")
    Container->>Stores: useCryptoStore.removeSymbol("AVAX")
    Container->>Stores: useIntegrityStore.removeSource("crypto:AVAX")
    alt Click outside dialog panel (mousedown) OR Press Escape
        User->>Modal: mousedown(backdrop) / keydown(Escape)
        Modal->>Container: onClose()
    end
```

## Atomic Design Component Map

```text
src/
├── domain/
│   ├── crypto/types.ts                   # DEFAULT_CRYPTO_WATCHLIST = ['BTC','ETH','ADA','SOL','BNB','XRP','LINK']
│   ├── pix/types.ts                      # PixProviderQuote, PixSignalLevel, PixSignalEvaluation
│   └── math/
│       ├── macroArbitrage.ts             # + buildCarryTradeInput, simulateCarryTrade (100% cov)
│       ├── cryptoRisk.ts                 # + deriveRollingUpsideTarget (100% cov)
│       └── pixArbitrage.ts               # + rankPixProviders (100% cov)
├── infrastructure/
│   └── feeds/
│       └── comparaPixClient.ts           # GET https://api.comparapix.ar/quotes (Zod + https:// sanitize)
├── application/
│   ├── integrity/fetchWithIntegrity.ts   # + runWithIntegrity<T> (reused by fetchWithIntegrity)
│   ├── pix/evaluatePixSignal.ts          # Fail-closed PIX evaluator
│   ├── stores/
│   │   ├── useIntegrityStore.ts          # + removeSource, selectCanRecommendSource, selectGlobalIntegritySummary
│   │   └── usePixStore.ts                # Atomic PIX Zustand store + selectPixEvaluation
│   └── dashboard/
│       └── refreshMarketData.ts          # refreshMacroFeed, refreshCryptoSymbol, refreshPixFeed, refreshAllMarketData
└── ui/
    ├── hooks/
    │   └── useMediaQuery.ts              # Mobile-first media query hook (md: 768px)
    ├── atoms/
    │   ├── IntegrityBadge.tsx            # (existing) role="status", HH:mm:ss, Lucide-only
    │   ├── Button.tsx                    # closed variants (primary|secondary|success|danger|ghost), h-9/h-10
    │   ├── StatusPill.tsx                # strictly <span> (zero false affordance), Lucide-only
    │   ├── FormInput.tsx                 # h-10 px-3 tabular-nums + label + unit suffix
    │   └── FormSelect.tsx                # h-10 px-3 + centered Lucide ChevronDown
    ├── molecules/
    │   ├── DashboardHeader.tsx           # Activity icon + title + IntegrityBadge + refresh button
    │   ├── FailClosedBanner.tsx          # role="alert" naming degraded domain(s)
    │   ├── DashboardTabs.tsx             # single-row role="tablist" (Semáforos | PIX | Simulador)
    │   ├── QuoteChip.tsx                 # non-interactive FX quote metric tile
    │   ├── CryptoAssetRow.tsx            # regime + funding/OI cascade + VaR 95/99 + R:R > 2.5:1
    │   ├── PixProviderRow.tsx            # rank + provider + rate + diff% + optional https:// link (noopener)
    │   └── ModalDialog.tsx               # w-full max-w-md, mousedown outside + Escape, no backdrop-blur-xl
    ├── organisms/
    │   ├── MacroTrafficLightCard.tsx     # Tasa vs Dólar, 4 FX quotes, spreads, 30/90d Z-Score (|Z|>2.0)
    │   ├── CryptoWatchlistSection.tsx    # Adaptive 3/10 pagination (Ver más/Ver menos), Gestionar CTA
    │   ├── WatchlistModal.tsx            # Add/remove symbols (bg-emerald-600 / bg-rose-600)
    │   ├── PixBestRateCard.tsx           # "Más barato hoy", ARS/USDT switch, savings, adaptive 3/10 pagination
    │   └── CarryTradeSimulatorCard.tsx   # ARS/USD Carry Trade simulator via simulateCarryTrade (fail-closed)
    └── containers/
        └── DashboardContainer.tsx        # Zustand selectors, domain-scoped gating, polling, timers, modal
```

## Key Contracts (Closed Types — Zero `any`)

```ts
// src/domain/math/pixArbitrage.ts
export type PixQuoteCurrency = 'ARS' | 'USDT';

export interface PixProviderRateInput {
  readonly slug: string;
  readonly displayName: string;
  readonly isPix: boolean;
  readonly brlArs: number | null;
  readonly brlUsdt: number | null;
  readonly url: string | null;
}

export interface RankedPixProvider {
  readonly slug: string;
  readonly displayName: string;
  readonly rate: number;
  readonly rank: number;
  readonly diffFromCheapestPct: number;
  readonly url: string | null;
}

export type PixRankingResult =
  | { readonly status: 'NO_QUOTES'; readonly currency: PixQuoteCurrency }
  | {
      readonly status: 'READY';
      readonly currency: PixQuoteCurrency;
      readonly cheapest: RankedPixProvider;
      readonly mostExpensive: RankedPixProvider;
      readonly averageRate: number;
      readonly savingsVsAveragePct: number;
      readonly savingsVsWorstPct: number;
      readonly ranked: readonly RankedPixProvider[];
    };

export function rankPixProviders(
  providers: readonly PixProviderRateInput[],
  currency: PixQuoteCurrency,
): PixRankingResult;

// src/domain/pix/types.ts
export interface PixProviderQuote extends PixProviderRateInput {
  readonly logoUrl: string | null;
}

export type PixSignalLevel = 'BEST_RATE' | 'NO_DATA' | 'BLOCKED';

export interface PixSignalEvaluation {
  readonly signal: PixSignalLevel;
  readonly canRecommend: boolean;
  readonly currency: PixQuoteCurrency;
  readonly headline: string;
  readonly ranking: PixRankingResult;
}

// src/domain/math/macroArbitrage.ts
export type CarryCurrency = 'ARS' | 'USD';

export interface CarryTradeSimulationInput {
  readonly amount: number;
  readonly currency: CarryCurrency;
  readonly rateKind: 'TNA' | 'TEA';
  readonly annualRatePct: number;
  readonly horizonDays: number;
  readonly entryUsdRate: number;
  readonly expectedDevaluationPct: number;
  readonly brokerFeePct: number;
  readonly slippagePct: number;
}

export function buildCarryTradeInput(sim: CarryTradeSimulationInput): CarryTradeInput | null;
export function simulateCarryTrade(sim: CarryTradeSimulationInput): CarryTradeResult | null;

// src/domain/math/cryptoRisk.ts
export function deriveRollingUpsideTarget(
  dailyCloses: readonly number[],
  currentPrice: number,
): number | null;

// src/application/integrity/fetchWithIntegrity.ts
export interface RunWithIntegrityParams<T> {
  readonly sourceId: string;
  readonly fetchData: () => Promise<FetchResult<T>>;
  readonly extractPrice: (data: T) => number;
  readonly baseline: readonly PriceTick[];
  readonly cache: SnapshotCachePort;
  readonly now?: () => number;
  readonly staleThresholdMs?: number;
  readonly outlierOptions?: OutlierGuardOptions;
}

export function runWithIntegrity<T>(
  params: RunWithIntegrityParams<T>,
): Promise<FetchWithIntegrityOutcome<T>>;

// src/application/stores/useIntegrityStore.ts
export interface GlobalIntegritySummary {
  readonly status: IntegrityStatus;
  readonly capturedAtMs: number | null;
  readonly canRecommendArbitrage: boolean;
  readonly warningReason: string | null;
  readonly degradedSourceIds: readonly string[];
}

export function selectCanRecommendSource(state: IntegrityStoreState, sourceId: string): boolean;
export function selectGlobalIntegritySummary(state: IntegrityStoreState): GlobalIntegritySummary;

// src/application/dashboard/refreshMarketData.ts
export const MACRO_SOURCE_ID = 'macro:dolarapi';
export const PIX_SOURCE_ID = 'pix:comparapix';
export const cryptoSourceId = (symbol: string): string => `crypto:${normalizeCryptoSymbol(symbol)}`;

// src/ui/molecules/DashboardTabs.tsx
export type DashboardTabId = 'overview' | 'pix' | 'simulator';

// Adaptive pagination constants (shared by CryptoWatchlistSection & PixBestRateCard)
export const MOBILE_LIST_LIMIT = 3;
export const DESKTOP_LIST_LIMIT = 10;
```

## File Changes

| File | Action | Description |
|---|---|---|
| `src/domain/math/pixArbitrage.ts` | Create | Pure `rankPixProviders` (100% cov) |
| `src/domain/math/pixArbitrage.test.ts` | Create | Exhaustive tests: filtering, sorting, tie-breaking, savings, `NO_QUOTES`, non-finite/negative rejection |
| `src/domain/math/macroArbitrage.ts` | Modify | Export `buildCarryTradeInput`, `simulateCarryTrade` (100% cov) |
| `src/domain/math/macroArbitrage.test.ts` | Modify | Tests for ARS/USD simulation, TNA/TEA, devaluation, friction, invalid inputs |
| `src/domain/math/cryptoRisk.ts` | Modify | Export `deriveRollingUpsideTarget` (100% cov) |
| `src/domain/math/cryptoRisk.test.ts` | Modify | Tests for pullback below 30d high, extended at high, empty/invalid inputs |
| `src/domain/pix/types.ts` | Create | `PixProviderQuote`, `PixSignalLevel`, `PixSignalEvaluation` |
| `src/domain/crypto/types.ts` | Modify | Reorder `DEFAULT_CRYPTO_WATCHLIST` to `['BTC', 'ETH', 'ADA', 'SOL', 'BNB', 'XRP', 'LINK']` |
| `src/infrastructure/feeds/comparaPixClient.ts` | Create | Public `https://api.comparapix.ar/quotes` Zod client + `https://` URL sanitization |
| `src/infrastructure/feeds/comparaPixClient.test.ts` | Create | Tests for valid dictionary parsing, null/missing fields, non-HTTPS URL stripping, empty/corrupt rejection |
| `src/application/integrity/fetchWithIntegrity.ts` | Modify | Export `runWithIntegrity<T>`; refactor `fetchWithIntegrity` to delegate |
| `src/application/integrity/fetchWithIntegrity.test.ts` | Modify | Tests for `runWithIntegrity` (multi-endpoint, outlier, SWR fallback) |
| `src/application/stores/useIntegrityStore.ts` | Modify | Add `removeSource`, `selectCanRecommendSource`, `selectGlobalIntegritySummary` |
| `src/application/stores/useIntegrityStore.test.ts` | Modify | Tests for domain isolation, `removeSource`, severity precedence, `degradedSourceIds` |
| `src/application/pix/evaluatePixSignal.ts` | Create | Fail-closed PIX signal evaluator |
| `src/application/pix/evaluatePixSignal.test.ts` | Create | Tests for `BEST_RATE`, `NO_DATA`, and `BLOCKED` |
| `src/application/stores/usePixStore.ts` | Create | Atomic Zustand PIX store (`ARS`/`USDT` + providers) + `selectPixEvaluation` |
| `src/application/stores/usePixStore.test.ts` | Create | Tests for state updates, currency switching, and fail-closed selector |
| `src/application/dashboard/refreshMarketData.ts` | Create | Live DolarApi + Binance + ComparaPix orchestrator via `runWithIntegrity` |
| `src/application/dashboard/refreshMarketData.test.ts` | Create | Tests for parallel refresh, partial outage isolation, outlier rejection, OI delta, cache fallback |
| `src/ui/hooks/useMediaQuery.ts` (+ `.test.ts`) | Create | Safe responsive media query hook (`min-width: 768px`, mobile-first fallback) |
| `src/ui/atoms/{Button,StatusPill,FormInput,FormSelect}.tsx` (+ `atoms.test.tsx`) | Create | Atomic primitives (`h-9`/`h-10`, `bg-emerald-600`/`bg-rose-600`, zero false affordance) |
| `src/ui/molecules/{DashboardHeader,FailClosedBanner,DashboardTabs,QuoteChip,CryptoAssetRow,PixProviderRow,ModalDialog}.tsx` (+ `ModalDialog.test.tsx`) | Create | Pure molecules (3-tab bar, secure `noopener` PIX links, accessible modal `mousedown` + `Escape`) |
| `src/ui/organisms/MacroTrafficLightCard.tsx` (+ `.test.tsx`) | Create | Pure Macro traffic light organism (Tasa vs Dólar, 4 FX quotes, 30/90d Z-Score) |
| `src/ui/organisms/CryptoWatchlistSection.tsx` (+ `.test.tsx`) | Create | Pure Crypto watchlist with adaptive 3/10 pagination (incl. `ADA`) |
| `src/ui/organisms/WatchlistModal.tsx` (+ `.test.tsx`) | Create | Pure modal for adding/removing Binance symbols |
| `src/ui/organisms/PixBestRateCard.tsx` (+ `.test.tsx`) | Create | Pure PIX Comparator ("Más barato hoy", `ARS`/`USDT`, savings, adaptive 3/10 pagination, fail-closed) |
| `src/ui/organisms/CarryTradeSimulatorCard.tsx` (+ `.test.tsx`) | Create | Pure ARS/USD Carry Trade simulator via `simulateCarryTrade` (fail-closed) |
| `src/ui/containers/DashboardContainer.tsx` (+ `.test.tsx`) | Create | Stateful container connecting all 4 stores, live polling, timers, 3 tabs, modal, domain-scoped gating |
| `src/App.tsx` (+ `src/App.test.tsx`) | Modify | Render `<DashboardContainer />` and update shell test |

## Testing Strategy

| Layer | What to Test | Approach |
|---|---|---|
| Pure Math (`src/domain/math/**`) | Every branch of `pixArbitrage.ts`, `macroArbitrage.ts`, `cryptoRisk.ts` | Vitest, 100/100/100/100% enforced by `vitest.config.ts` |
| Feeds (`src/infrastructure/feeds/**`) | ComparaPix Zod parsing, null rates, `https://` link sanitization, zero-PIX rejection via `createSafeFetcher` | Vitest + stubbed `fetch` |
| Application (`src/application/**`) | `runWithIntegrity`, domain-scoped `selectCanRecommendSource`, `selectGlobalIntegritySummary`, `evaluatePixSignal`, `usePixStore`, `refreshMarketData` | Vitest + `InMemorySnapshotCache` + stubbed `fetch` |
| UI Presentational (`atoms`, `molecules`, `organisms`) | Zero false affordance, zero emoji+Lucide, `mousedown` + `Escape` modal, adaptive 3/10 pagination on Crypto & PIX, `rel="noopener noreferrer"` on `https://` links, ARS/USD Carry & PIX switches | Vitest + React Testing Library + `@testing-library/user-event` |
| UI Integration (`DashboardContainer`, `App`) | Full flow: initial fail-closed → `FRESH` unlock → ComparaPix-only failure leaves Macro/Crypto active while locking PIX → 10m `STALE` lock → watchlist add/remove → 3-tab navigation | Vitest + RTL |

## Migration / Rollout

Purely additive modules and UI. IndexedDB database `quant-pulse-cache` (`DB_VERSION = 1`, store `snapshots`) stores `pix:comparapix` alongside `macro:dolarapi` and `crypto:<SYMBOL>` with zero schema migration needed.

## Open Questions

None blocking — confirm with PO at updated Checkpoint 1/2:
1. Domain-scoped fail-closed isolation: if ComparaPix fails/CORS, **only PIX** locks to `BLOCKED` (showing last cached snapshot + degraded status in top `IntegrityBadge`), while healthy `FRESH` Macro and Crypto continue working (and vice versa).
2. Single-row 3-tab bar (`Semáforos` | `PIX` | `Simulador`) so `Semáforos` remains cleanly above-the-fold on 375px mobile and `PIX` is 1 tap away with *"Más barato hoy: <Proveedor>"* + top 3 cheapest wallets.
3. Confirming earlier items: **ADA** in top 3 mobile slots (`BTC, ETH, ADA`) and **30d rolling high** as automatic Crypto upside target for `R:R > 2.5:1`.
