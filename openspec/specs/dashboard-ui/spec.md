# dashboard-ui Specification

## Purpose

Deliver Quant-Pulse's Mobile-First (`100dvh`) analytical dashboard integrating live DolarApi, Binance public, and ComparaPix public feeds through Core 3's fail-closed integrity pipeline, rendering above-the-fold Macro and Crypto traffic lights (including **ADA** and extensible watchlist management), a **PIX Rate Comparator** identifying the cheapest wallet/exchange in ARS or USDT, and a real-time ARS/USD Carry Trade / Rulo simulator — enforcing strict domain-scoped fail-closed gating, adaptive 3/10 pagination, and Mobile-First UX invariants.

## Requirements

### Requirement: Mobile-First Above-the-Fold Shell & Compact 3-Tab Navigation

The dashboard root MUST occupy `h-dvh` (`100dvh`) without horizontal overflow, MUST NOT use `w-screen` or `100vw` combined with fixed horizontal paddings, MUST use `h-fit` on content cards (never fixed `min-h-[...]`), and MUST present a single-row header with `IntegrityBadge` (`HH:mm:ss`) and a single-row compact 3-tab bar (`Semáforos` default | `PIX` | `Simulador`, uniform `h-9`, no wrapping at `360px`) so the user can read both Macro ("¿Conviene tasa o dólar?") and Crypto ("¿Zona de compra o sobrecalentada?") verdicts above the fold in under 3 seconds, and reach PIX or Simulator in 1 tap.

#### Scenario: Initial mobile render displays header, integrity status, single-row 3-tab bar, and Macro + Crypto traffic lights
- GIVEN the user opens Quant-Pulse on a mobile viewport (`< 768px`)
- WHEN `DashboardContainer` renders
- THEN the shell uses `h-dvh` with zero `w-screen`, `100vw`, or `backdrop-blur-xl` classes
- AND the header displays the Lucide `Activity` icon (without emojis), title `Quant-Pulse`, `IntegrityBadge` (`role="status"`), and a manual refresh button (`h-9 w-9`)
- AND a single-row `role="tablist"` renders `Semáforos` (`aria-selected="true"`), `PIX`, and `Simulador` with uniform `h-9` height and `whitespace-nowrap`
- AND both `MacroTrafficLightCard` and `CryptoWatchlistSection` are rendered on the active `Semáforos` tab

#### Scenario: Switching tabs reveals PIX Comparator and Carry Trade Simulator cleanly
- GIVEN the dashboard is rendered on `Semáforos`
- WHEN the user activates the `PIX` tab
- THEN `PIX` becomes `aria-selected="true"` and `PixBestRateCard` is displayed
- WHEN the user activates the `Simulador` tab
- THEN `Simulador` becomes `aria-selected="true"` and `CarryTradeSimulatorCard` is displayed without losing previous currency or simulator state

### Requirement: Live Market Orchestration & Domain-Scoped Fail-Closed Integrity Isolation

The dashboard MUST automatically fetch DolarApi (`macro:dolarapi`), every symbol in `useCryptoStore.watchlist` (`crypto:<SYMBOL>`), and ComparaPix (`pix:comparapix`) on mount via Core 3 `runWithIntegrity` (HTTPS strict, 3s timeout, Zod validation, `>4σ` flash outlier guard, `IndexedDbSnapshotCache` SWR fallback), MUST support manual refresh and periodic polling with clean interval teardown on unmount, and MUST periodically run `refreshFreshness` so snapshots older than `10 minutes` transition to `STALE`.

Fail-closed gating MUST be enforced **per domain source** (`selectCanRecommendSource`) alongside a transparent **global header status** (`selectGlobalIntegritySummary`):
- Macro (`MacroTrafficLightCard` & `CarryTradeSimulatorCard`) SHALL allow recommendations ONLY when `macro:dolarapi` is `FRESH`.
- Each Crypto asset (`symbol`) SHALL allow recommendations ONLY when `crypto:<SYMBOL>` is `FRESH`.
- PIX (`PixBestRateCard`) SHALL allow recommendations ONLY when `pix:comparapix` is `FRESH`.
- Whenever ANY tracked source is non-`FRESH` (`OFFLINE_EMPTY`, `OFFLINE_FALLBACK`, `STALE`, `ANOMALY_BLOCKED`), the top header `IntegrityBadge` MUST reflect the worst-case status (`ANOMALY_BLOCKED` > `OFFLINE_EMPTY` > `STALE` > `OFFLINE_FALLBACK` > `FRESH`) with the oldest non-null `HH:mm:ss` timestamp, and `FailClosedBanner` (`role="alert"`) MUST explicitly identify which domain(s) are blocked — WITHOUT knocking out unrelated healthy `FRESH` domains.

#### Scenario: Successful live refresh unlocks Macro, Crypto, and PIX recommendations
- GIVEN DolarApi, Binance (all watchlist symbols), and ComparaPix all return valid payloads within `4σ`
- WHEN `DashboardContainer` mounts and completes its initial refresh
- THEN `IntegrityBadge` displays `FRESH` (`En vivo`) with a valid `HH:mm:ss` timestamp
- AND no fail-closed alert banner is rendered
- AND Macro, Crypto, and PIX sections display their live evaluated recommendations

#### Scenario: ComparaPix outage or CORS failure blocks PIX fail-closed without breaking fresh Macro or Crypto
- GIVEN `macro:dolarapi` and `crypto:ADA` are `FRESH`, while `pix:comparapix` fails network/CORS (falling back to cache or `OFFLINE_EMPTY`)
- WHEN the dashboard renders
- THEN `IntegrityBadge` displays the degraded worst-case status (`OFFLINE_FALLBACK`, `STALE`, or `OFFLINE_EMPTY`) with `HH:mm:ss` (or `--:--:--`)
- AND `FailClosedBanner` (`role="alert"`) warns that `PIX` recommendations are blocked
- AND `PixBestRateCard` forces `BLOCKED` and does NOT display an active "Más barato hoy" recommendation
- AND `MacroTrafficLightCard` and `crypto:ADA` continue displaying their `FRESH` evaluated verdicts unaffected

#### Scenario: Macro outlier (>4σ) or stale (>10m) blocks Macro and Carry Simulator fail-closed
- GIVEN `macro:dolarapi` transitions to `ANOMALY_BLOCKED` or `STALE` (after `10 min + 1s` via `refreshFreshness`)
- WHEN the dashboard renders
- THEN `MacroTrafficLightCard` displays `BLOCKED` and `CarryTradeSimulatorCard` locks its verdict to `Bloqueado por integridad`
- AND `IntegrityBadge` reflects `ANOMALY_BLOCKED` or `STALE` with `HH:mm:ss`

#### Scenario: Freshness timer auto-locks aged sources after 10 minutes
- GIVEN all sources were initially `FRESH` at `t = 0`
- WHEN `10 minutes + 1 second` elapse without a newer fetch and `refreshFreshness` executes
- THEN all aged sources transition to `STALE` and Macro, Crypto, Simulator, and PIX recommendations all lock to `BLOCKED`

### Requirement: Macro Traffic Light (Tasa vs Dólar, Quotes, Spreads & 30/90d Z-Score)

The `MacroTrafficLightCard` MUST display the evaluated Macro traffic light (`OPPORTUNITY`, `NEUTRAL`, `CAUTION`, or `BLOCKED`), live `MEP`, `CCL`, `BLUE`, and `CRIPTO` quotes, `Blue/MEP` and `Cripto/MEP` spreads, and a 30d/90d rolling window toggle (`h-9`) showing Z-Score and `|Z| > 2.0` convergence anomaly alerts with reversion probability (or a clear sample progress indicator when `status === 'INSUFFICIENT_HISTORY'`).

#### Scenario: Convergence anomaly (|Z| > 2.0) highlights Macro opportunity when macro:dolarapi is FRESH
- GIVEN `macro:dolarapi` is `FRESH`, live quotes are loaded, and `blueZScore` has `status: 'READY'`, `zScore: 2.35`, `signal: 'PREMIUM_ANOMALY'`, `reversionProbability: 0.981`
- WHEN `MacroTrafficLightCard` renders
- THEN it displays the `OPPORTUNITY` traffic light pill (non-interactive `<span>`), the 4 FX quotes (`MEP`, `CCL`, `BLUE`, `CRIPTO`), spreads, `Z = +2.35σ`, and the `|Z| > 2.0` convergence alert with reversion probability `98.1%`

#### Scenario: Rolling Z-Score window toggles cleanly between 30d and 90d and handles insufficient history
- GIVEN fewer than 30 gap samples have been collected
- WHEN `MacroTrafficLightCard` renders and the user toggles from `30d` to `90d`
- THEN `useMacroStore.windowDays` updates to `90` and the card renders `INSUFFICIENT_HISTORY` progress (e.g. `1/90 muestras`) without `NaN` or runtime errors

### Requirement: Multi-Asset Crypto Watchlist (incl. ADA), Adaptive Pagination & Accessible Management Modal

The `CryptoWatchlistSection` MUST render multi-asset risk evaluations from `useCryptoStore` (including **ADA** visible by default in the initial mobile 3-item view) showing market regime (`RANGE_LOW_VOL`, `STRONG_TREND`, `PANIC_LIQUIDATION`), perpetual funding/OI squeeze alerts (`CASCADE_LONG_SQUEEZE`, `CASCADE_SHORT_SQUEEZE`, `ELEVATED`), VaR 95/99%, and `R:R` ratio against the `> 2.5:1` threshold. The list MUST implement adaptive pagination: at most `3` assets visible initially on mobile (`< 768px`) with a `"Ver más"` / `"Ver menos"` toggle button, and up to `10` assets visible initially on desktop (`>= 768px`). The watchlist MUST be extensible via an accessible `WatchlistModal` (`w-full max-w-md`, zero clipping) that closes cleanly on click-outside (`mousedown`) and `Escape`, and cleans up removed symbols from `useIntegrityStore`.

#### Scenario: Mobile viewport shows max 3 crypto assets initially (including ADA) with Ver más / Ver menos
- GIVEN a mobile viewport (`< 768px`) and the default 7-asset watchlist (`BTC`, `ETH`, `ADA`, `SOL`, `BNB`, `XRP`, `LINK`)
- WHEN `CryptoWatchlistSection` renders
- THEN exactly `3` asset rows are visible initially (`BTC`, `ETH`, and `ADA`)
- AND a button labeled `Ver más` (`aria-expanded="false"`) is rendered
- WHEN the user clicks `Ver más`
- THEN all `7` asset rows become visible and the button updates to `Ver menos` (`aria-expanded="true"`)
- WHEN the user clicks `Ver menos`
- THEN the list collapses back to `3` visible rows

#### Scenario: Desktop viewport shows up to 10 crypto assets initially before paginating
- GIVEN a desktop viewport (`>= 768px`)
- WHEN the watchlist has `7` assets
- THEN all `7` assets are visible immediately and no `Ver más` button is rendered
- WHEN the watchlist grows to `12` assets
- THEN `10` assets are visible initially and clicking `Ver más` reveals all `12`

#### Scenario: Watchlist modal adds/removes symbols and closes via click-outside mousedown or Escape
- GIVEN the user clicks `Gestionar` to open `WatchlistModal`
- WHEN the modal renders
- THEN the dialog uses `role="dialog"`, `aria-modal="true"`, `w-full max-w-md`, and contains zero `w-screen`, `100vw`, or `backdrop-blur-xl` classes
- WHEN the user enters `avax` and clicks `Agregar` (`variant="success"`, `bg-emerald-600`)
- THEN `AVAX` is added to `useCryptoStore.watchlist` and a targeted live refresh for `crypto:AVAX` is triggered
- WHEN the user clicks `Quitar` (`variant="danger"`, `bg-rose-600`) on `AVAX`
- THEN `AVAX` is removed from `useCryptoStore.watchlist` AND `crypto:AVAX` is removed from `useIntegrityStore.sources`
- WHEN the user dispatches `mousedown` outside the dialog panel OR presses `Escape`
- THEN the modal closes cleanly

### Requirement: PIX Rate Comparator (Pure Math Ranking, ComparaPix Public Feed & Adaptive Pagination)

The math domain (`src/domain/math/pixArbitrage.ts`) MUST provide pure `rankPixProviders(providers, currency: 'ARS' | 'USDT')` filtering strictly to `isPix === true` and finite positive rates (`> 0`), sorting ascending by rate (deterministic alphabetical slug tie-breaker), identifying `cheapest`, `mostExpensive`, `averageRate`, `savingsVsAveragePct`, `savingsVsWorstPct`, and per-provider `diffFromCheapestPct`, or returning `NO_QUOTES` when no valid quotes exist.

The ComparaPix adapter (`src/infrastructure/feeds/comparaPixClient.ts`) MUST fetch `https://api.comparapix.ar/quotes` via Core 3 `safeFetch` (zero API keys, 3s timeout, strict HTTPS), validate the dictionary defensively with Zod (`optional`/`nullable` currency fields), sanitize provider URLs strictly to `https://` (omitting non-HTTPS links), and reject payloads with zero valid PIX entries as `INVALID_PAYLOAD`.

The `PixBestRateCard` organism MUST display **"Más barato hoy: `<Proveedor>`"** with the cheapest rate (`ARS/BRL` or `USDT/BRL`), savings `% vs promedio`, a currency toggle (`ARS` / `USDT`, `h-9`), and the ranked provider list using **mandatory adaptive pagination** (max `3` visible initially on mobile with `"Ver más / Ver menos"`, up to `10` on desktop). Optional external wallet links SHALL ONLY render for verified `https://` URLs and MUST include `target="_blank" rel="noopener noreferrer"`.

#### Scenario: Pure PIX ranking identifies cheapest provider, savings, and deterministic tie-breaking
- GIVEN valid `isPix: true` providers (`fiwind`: `215.4`, `belo`: `218.0`, `lemon`: `222.0`) plus one `isPix: false` provider (`ignored`: `190.0`) and one null-rate provider
- WHEN `rankPixProviders(providers, 'ARS')` runs
- THEN `status` is `READY`, `cheapest.slug` is `'fiwind'` (`rate: 215.4`, `diffFromCheapestPct: 0`), `mostExpensive.slug` is `'lemon'`, `ignored` and null-rate providers are excluded, and `savingsVsAveragePct` and `savingsVsWorstPct` are exact positive decimals
- WHEN two valid providers share the exact same lowest rate (`belo`: `215.0`, `astropay`: `215.0`)
- THEN `'astropay'` ranks `#1` deterministically by alphabetical slug order

#### Scenario: Empty or non-PIX quotes return NO_QUOTES without NaN
- GIVEN an empty list or providers without finite positive `USDT` rates
- WHEN `rankPixProviders(providers, 'USDT')` runs
- THEN it returns `{ status: 'NO_QUOTES', currency: 'USDT' }`

#### Scenario: ComparaPix client validates dictionary defensively and strips non-HTTPS URLs
- GIVEN a ComparaPix JSON response containing valid `fiwind` (`https://fiwind.io`, `BRLARS: 215.4`, `BRLUSDT: null`) and a provider with `url: "javascript:alert(1)"` or `"http://insecure.test"`
- WHEN `fetchComparaPixQuotes` runs via `createSafeFetcher`
- THEN `fiwind` preserves its `https://` URL and `brlUsdt: null`, while insecure URLs are sanitized to `null`
- WHEN the payload has zero valid `isPix: true` entries with positive rates
- THEN `safeFetch` returns `{ ok: false, code: 'INVALID_PAYLOAD' }`

#### Scenario: PIX tab renders cheapest wallet, ARS/USDT switch, adaptive 3/10 pagination, and safe external links
- GIVEN `pix:comparapix` is `FRESH` with 6 ranked PIX providers on a mobile viewport (`< 768px`)
- WHEN `PixBestRateCard` renders
- THEN it displays `"Más barato hoy: Fiwind"`, the `ARS/BRL` rate, savings `% vs promedio`, and exactly `3` ranked provider rows initially with a `Ver más` (`aria-expanded="false"`) button
- AND every rendered provider external link has `href` starting with `https://`, `target="_blank"`, and `rel="noopener noreferrer"`
- WHEN the user switches currency to `USDT`
- THEN the ranking recalculates for `USDT/BRL` via `rankPixProviders`
- WHEN the user clicks `Ver más`
- THEN all `6` providers are displayed and the button changes to `Ver menos`
- WHEN rendered on a desktop viewport (`>= 768px`) with 6 providers
- THEN all `6` providers are visible immediately (up to 10 before paginating)

#### Scenario: PIX fail-closed lock hides active recommendation when pix:comparapix is not FRESH
- GIVEN `pix:comparapix` has `canRecommendArbitrage: false` (e.g., `STALE`, `ANOMALY_BLOCKED`, or `OFFLINE_FALLBACK`)
- WHEN `PixBestRateCard` renders
- THEN `evaluatePixSignal` returns `signal: 'BLOCKED'`
- AND the card renders a non-interactive `Bloqueado por integridad` pill and MUST NOT display `"Más barato hoy"` as an active recommendation

### Requirement: Real-Time Carry Trade / Rulo Simulator (ARS or USD)

The `CarryTradeSimulatorCard` MUST allow entering capital in `ARS` or `USD`, selecting `TNA` or `TEA`, FX reference (`MEP`, `CCL`, `BLUE`, `CRIPTO`), horizon in days, expected devaluation `%`, broker commission `%`, and slippage `%`, using uniform `h-10` inputs/selects (`px-3`, centered chevron). All calculations SHALL delegate to `simulateCarryTrade` in `src/domain/math/macroArbitrage.ts` (zero duplicated UI formulas). When `macro:dolarapi` has `canRecommendArbitrage === false`, the simulator MUST lock its recommendation verdict as `BLOCKED`.

#### Scenario: Live Carry Trade calculation updates in real time for ARS and USD inputs
- GIVEN `macro:dolarapi` is `FRESH` and live `MEP` ask is `1200`
- WHEN the user enters `1000` `USD`, `TNA 48%`, `30` days, `0.83%` expected devaluation, `0.5%` broker fee, and `0.2%` slippage
- THEN `simulateCarryTrade` runs in real time and displays `netProfitArs`, `netProfitUsd`, `netReturnUsdPct`, `breakEvenExitUsdRate`, and verdict `Conviene Tasa` (`FAVORS_CARRY`)
- WHEN the user raises expected devaluation to `10%`
- THEN the verdict updates immediately to `Conviene Dólar` (`FAVORS_DOLLAR`)

#### Scenario: Simulator locks recommendation verdict when macro:dolarapi integrity is compromised
- GIVEN `macro:dolarapi` has `canRecommendArbitrage: false`
- WHEN `CarryTradeSimulatorCard` renders with any input values
- THEN the recommendation verdict is forced to `Bloqueado por integridad` (`BLOCKED`) and MUST NOT display `Conviene Tasa` or `Conviene Dólar`

#### Scenario: Invalid simulator inputs fail gracefully without NaN
- GIVEN the user clears capital or enters `0` or broker fee + slippage `>= 100%`
- WHEN `CarryTradeSimulatorCard` renders
- THEN it displays a validation hint (`Ingresá parámetros válidos`) and NEVER renders `NaN` or `Infinity`

### Requirement: UX Symmetry, Zero False Affordance & Zero Icon Duplication

All interactive buttons, inputs, and selects MUST share uniform modular heights (`h-9` or `h-10`) and horizontal padding (`px-3`) on a 4px/8px grid. Informative badges, traffic light pills, and `IntegrityBadge` MUST be non-interactive `<span>` elements (never `<button>`). All icons MUST come exclusively from `lucide-react` with zero Unicode emojis alongside Lucide icons. Action buttons confirming additions or removals MUST use semantic variants (`variant="success"` with `bg-emerald-600`, `variant="danger"` with `bg-rose-600`). External links MUST use `target="_blank" rel="noopener noreferrer"` and strictly `https://` URLs.

#### Scenario: Presentational audit passes anti-pattern invariants across all tabs and modals
- GIVEN the dashboard (`Semáforos`, `PIX`, `Simulador`) and `WatchlistModal` are rendered
- WHEN inspecting rendered DOM elements
- THEN no status pill or `IntegrityBadge` has role `button`
- AND no rendered text contains Unicode emojis (`[\u{1F300}-\u{1FAFF}]`)
- AND no element contains `w-screen`, `100vw`, `backdrop-blur-xl`, or fixed `min-h-[` height locks
- AND every `<a target="_blank">` has `rel="noopener noreferrer"` and an `https://` `href`
