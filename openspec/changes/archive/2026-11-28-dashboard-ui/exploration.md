## Exploration: dashboard-ui

### Current State
- `main` has all 3 quantitative cores implemented and verified (`scaffolding-base`, `data-integrity-core` Core 3, `macro-arbitrage-core` Core 1, `crypto-regime-core` Core 2) with 80 passing tests and 100/100/100/100% coverage in `src/domain/math/**`.
- `src/App.tsx` currently renders only a placeholder shell (`Sistema listo`), with no live data wiring to `dolarApiClient`, `binanceClient`, `IndexedDbSnapshotCache`, or the Zustand stores (`useIntegrityStore`, `useMacroStore`, `useCryptoStore`).
- `src/index.css` already configures Tailwind 4 theme tokens (`--color-status-success`, `--color-status-danger`, `--color-status-stale`) and `100dvh` viewport lock (`height: 100dvh; overflow: hidden`).
- `src/ui/atoms/IntegrityBadge.tsx` already implements `role="status"`, second-precision `HH:mm:ss` formatting, Lucide-only icons (zero emojis), and semantic colors for all 5 `IntegrityStatus` states (`FRESH`, `STALE`, `OFFLINE_FALLBACK`, `ANOMALY_BLOCKED`, `OFFLINE_EMPTY`).
- **Product Owner addition**: Add a live **PIX Rate Comparator** showing the cheapest PIX rate (`ARS/BRL` or `USDT/BRL`) and **where it is cheapest** across Argentine wallets/exchanges (Fiwind, Belo, Lemon, Mercado Pago, Prex, etc.) via public **ComparaPix API** (`GET https://api.comparapix.ar/quotes`, zero API keys, strict HTTPS).

### Integration Gaps & Opportunities Identified
1. **Multi-endpoint integrity wrapper**: `fetchWithIntegrity` (`src/application/integrity/fetchWithIntegrity.ts`) currently accepts a single `{ url, schema, fetcher }`, whereas `fetchBinanceCryptoSnapshot` combines 3 parallel HTTPS endpoints (`premiumIndex`, `openInterest`, `klines`). Extracting an exported `runWithIntegrity<T>` helper accepting `fetchData: () => Promise<FetchResult<T>>` lets DolarApi (`macro:dolarapi`), Binance (`crypto:<SYMBOL>`), and ComparaPix (`pix:comparapix`) all flow through the exact same Core 3 `outlierGuard` (`>4σ` in `<1s`), `IndexedDbSnapshotCache` SWR fallback, and fail-closed state machine without duplication.
2. **Domain-scoped fail-closed isolation + global header visibility**:
   - `useIntegrityStore` currently has `selectCanRecommendArbitrage` (all-or-nothing across all sources). With 3 independent external providers (DolarApi, Binance per symbol, ComparaPix), a CORS issue or timeout on ComparaPix MUST block PIX recommendations fail-closed (`BLOCKED`) **without** knocking out healthy `FRESH` Macro or Crypto recommendations (and vice versa).
   - Solution: keep `selectCanRecommendArbitrage` untouched (backwards-compatible), add pure `selectCanRecommendSource(state, sourceId)` for per-domain gating (`macro:dolarapi`, `crypto:<SYMBOL>`, `pix:comparapix`), add `removeSource(sourceId)` for deleted watchlist symbols, and add `selectGlobalIntegritySummary(state)` (worst-case severity + oldest `capturedAtMs` + `degradedSources`) so the top header `IntegrityBadge` and `FailClosedBanner` always surface degraded feeds transparently.
3. **PIX Arbitrage Pure Math & ComparaPix Defensive Parsing**:
   - ComparaPix returns a provider-slug dictionary `{ [slug]: { isPix, logo, url, quotes: { BRLARS?, BRLUSDT?, BRLUSD? } } }`. Individual providers may omit a currency (`null`/`undefined`), have `isPix: false`, or supply non-HTTPS links.
   - Zod (`comparaPixClient.ts`) validates defensively with `z.record(z.string(), ...)`, sanitizes URLs strictly to `https://` (dropping insecure URLs so UI never renders unsafe links), normalizes rates (`finite > 0` else `null`), and rejects the whole payload (`INVALID_PAYLOAD`) if zero valid `isPix === true` entries exist.
   - Pure math (`src/domain/math/pixArbitrage.ts`, 100% coverage) ranks valid `isPix === true` providers ascending by rate (alphabetical slug tie-breaker) to identify `cheapest`, `mostExpensive`, `averageRate`, `savingsVsAveragePct`, `savingsVsWorstPct`, and per-provider `diffFromCheapestPct`.
4. **Carry Trade Simulator ARS/USD & percentage inputs**: Adding pure `buildCarryTradeInput` + `simulateCarryTrade` in `src/domain/math/macroArbitrage.ts` (100% coverage) keeps currency conversion (`USD → ARS`) and expected devaluation math strictly in `src/domain/math/`.
5. **Deterministic Crypto upside target (`targetUpsidePrice`)**: Adding pure `deriveRollingUpsideTarget(dailyCloses, currentPrice)` in `src/domain/math/cryptoRisk.ts` (100% coverage) derives the 30-day rolling resistance (`max(currentPrice, ...dailyCloses)`).
6. **ADA immediate visibility under mobile 3-item pagination**: Placing `ADA` in the first 3 entries of `DEFAULT_CRYPTO_WATCHLIST` (`['BTC', 'ETH', 'ADA', 'SOL', 'BNB', 'XRP', 'LINK']`) ensures **ADA** is visible immediately on mobile without tapping `"Ver más"`, while remaining 100% compatible with existing tests and `crypto-regime` spec.

### Approaches & Trade-Offs

| Decision | Option A | Option B | Recommendation |
|---|---|---|---|
| Multi-endpoint feed integrity | Export `runWithIntegrity` in `fetchWithIntegrity.ts` (reused by `fetchWithIntegrity`) | Separate integrity wrapper per feed | **Option A** — single source of truth for Core 3 outlier guard + SWR cache |
| Fail-closed isolation across 3 APIs | Domain-scoped `selectCanRecommendSource` (`macro:dolarapi`, `crypto:<SYM>`, `pix:comparapix`) + global worst-case header `IntegrityBadge` | Single global boolean blocking Macro/Crypto when ComparaPix fails CORS | **Option A** — strictly fail-closed per domain (never recommends on stale/offline/outlier data) without cross-domain collateral outages |
| Mobile above-the-fold navigation (`100dvh`) | Single-row 3-tab bar (`Semáforos` \| `PIX` \| `Simulador`, `h-9`, no wrap at 360px) | Long vertical scroll stacking Macro + Crypto + PIX + Simulator | **Option A** — clean 3s scan above the fold on mobile; 1 tap to PIX cheapest wallet or Simulator |
| ADA visibility in mobile 3-item cap | Reorder `DEFAULT_CRYPTO_WATCHLIST` to `['BTC', 'ETH', 'ADA', 'SOL', 'BNB', 'XRP', 'LINK']` | Keep `ADA` at index 3 (hidden behind `"Ver más"` on mobile) | **Option A** — ADA visible out of the box on both mobile and desktop |
| Crypto upside target for `R:R` | Pure `deriveRollingUpsideTarget` (30d rolling high from Binance klines) | Hardcoded arbitrary `+15%` target | **Option A** — mathematically grounded; flags extended assets at 30d highs as `WAIT`/sobrecalentadas |
| Adaptive pagination (Crypto & PIX) | `useMediaQuery('(min-width: 768px)')` with mobile-first `false` fallback (`3` mobile / `10` desktop) + `Ver más / Ver menos` | CSS-only `nth-child` hiding | **Option A** — clean DOM count, shared behavior across Crypto Watchlist and PIX Ranking, fully verifiable in Vitest + RTL |
| External wallet links in PIX | Render `<a>` ONLY for validated `https://` URLs with `target="_blank" rel="noopener noreferrer"` | Render raw API URLs unconditionally | **Option A** — prevents `javascript:`/`http:` XSS/MitM and tabnabbing |

### Risks
- **CORS / Rate-limits on ComparaPix or Binance in desktop browser**: Mitigated by domain-scoped fail-closed isolation (`selectCanRecommendSource`) + Core 3 `safeFetch` (3s timeout) + `IndexedDbSnapshotCache` SWR fallback + clear warning banner; other healthy domains remain operational.
- **Partial/null provider fields in ComparaPix JSON**: Mitigated by defensive Zod schema accepting optional/nullable currency quotes while filtering strictly to `isPix === true` and `finite > 0` in `rankPixProviders`.
- **Tab overflow on narrow `360px` mobile screens**: Mitigated by compact 3-column grid tablist (`Semáforos` | `PIX` | `Simulador`) with `h-9`, `px-2`, `whitespace-nowrap`.
- **False affordance or horizontal clipping in mobile modals**: Enforced by Atomic Design split (`StatusPill` strictly `<span>`, `ModalDialog` `w-full max-w-md` + `p-4`, zero `w-screen`/`100vw`, zero `backdrop-blur-xl`, click-outside `mousedown` + `Escape`).

### Ready for Proposal
Yes — all 3 existing cores plus the new ComparaPix specification are fully mapped and ready for PO confirmation.
