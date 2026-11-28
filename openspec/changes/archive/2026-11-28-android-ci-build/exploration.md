## Exploration: android-ci-build

### Current State
- `main` already delivers all 3 quantitative cores (`data-integrity-core`, `macro-arbitrage-core`, `crypto-regime-core`) plus the Mobile-First `100dvh` Dashboard UI and PIX Rate Comparator (`dashboard-ui`) with 130 passing tests and `100/100/100/100%` coverage in `src/domain/math/**`.
- `package.json` already pins `@capacitor/core: "^8.6.3"` and `@capacitor/cli: "^8.6.3"`, **without** `@capacitor/android` installed yet.
- `capacitor.config.ts` currently holds only the minimal baseline (`appId: 'com.quantpulse.app'`, `appName: 'Quant-Pulse'`, `webDir: 'dist'`), lacking explicit production hardening (`server.androidScheme: 'https'`, `server.cleartext: false`, `server.allowNavigation: []`, `android.allowMixedContent: false`, `android.webContentsDebuggingEnabled: false`, `android.useLegacyBridge: false`, `plugins.SystemBars` for Android 15/16 edge-to-edge, and `plugins.CapacitorHttp.enabled: false`).
- No `.github/workflows/` directory exists yet in the repository.
- Local development runs on Windows inside OneDrive (`Node v22.20.0`, recommended `Node 24 LTS`) with **no Android Studio, JDK, or emulator installed**, and `AGENT.md` strictly forbids executing `npm run build` locally (validating solely via `typecheck`, `test`, `test:coverage`, `lint`, and `format:check`).

### Capacitor 8 + Android Toolchain Verification
- **Capacitor 8 (`^8.6.3`)** official Android build requirements:
  - **Node.js**: `>= 22.0.0` (CI pinned to **Node 24 LTS**, matching `README.md` and `@types/node: ^24.0.0`).
  - **JDK**: **Java 21** (`temurin` via `actions/setup-java@v4`). Older JDKs (e.g., JDK 17) fail Capacitor 8 compilation (`invalid source release: 21`).
  - **Gradle / AGP**: Gradle Wrapper `8.14.3` + Android Gradle Plugin `8.13.0+` (bundled by `@capacitor/android@^8.6.3` template).
  - **Android SDK**: `compileSdkVersion = 36`, `targetSdkVersion = 36`, `minSdkVersion = 24` (Android 7.0+). Using `android-actions/setup-android@v3` on `ubuntu-latest` ensures SDK licenses are accepted deterministically without interactive prompts.
- **External HTTPS Feeds Consumed at Runtime**:
  - `https://dolarapi.com/v1/dolares` (Core 1 Macro)
  - `https://fapi.binance.com/fapi/v1/*` and `https://api.binance.com/api/v3/*` (Core 2 Crypto)
  - `https://api.comparapix.ar/quotes` (PIX Comparator)
  - All 3 feeds are public HTTPS JSON endpoints with zero API keys.
  - **`CapacitorHttp.enabled` MUST remain `false`**: Core 3 `safeFetch.ts` enforces a strict 3-second `AbortController` timeout. Capacitor's global `CapacitorHttp` monkey-patch over `window.fetch` does not reliably propagate `AbortSignal` socket cancellation on native Android. Keeping standard WebView `fetch` preserves 100% `AbortController` fidelity and respects Android's `network_security_config.xml` TLS validation.
  - **`server.allowNavigation: []`**: Guarantees the Capacitor WebView never navigates to external domains inside the privileged bridge; `<a target="_blank" rel="noopener noreferrer">` PIX wallet links open isolated in the Android system browser.
  - **`plugins.SystemBars` (`insetsHandling: 'css'`, `initialViewportFitValueHint: 'cover'`, `style: 'DARK'`)**: Capacitor 8's built-in edge-to-edge handler matches `index.html`'s `viewport-fit=cover` and prevents Android 15/16 (`targetSdk = 36`) status/navigation bars from overlapping the `100dvh` header or tabs.

### Tooling & Strict TDD Integration Findings
- `tsconfig.app.json` includes only `src` with `"types": ["vite/client"]` (browser-only, zero Node types).
- `tsconfig.node.json` already has `"types": ["node"]`, `"allowImportingTsExtensions": true`, `"strict": true`, `"noUncheckedIndexedAccess": true`, and `"exactOptionalPropertyTypes": true`, and is already validated by `npm run typecheck` (`tsc --noEmit && tsc -p tsconfig.node.json --noEmit`).
- Both local Node `v22.20.0` and CI Node `24` support native TypeScript execution (`node scripts/android/hardenAndroidCli.ts`) with erasable TS syntax (`import type`, explicit `.ts` extensions, zero `enum`/`namespace`) — **requiring zero extra runtime tools (`tsx`/`ts-node`)**.
- Placing Android hardening utilities, CLI, and contract tests under `scripts/android/` and adding `"scripts/**/*.ts"` to `tsconfig.node.json` plus a `globals.node` override in `eslint.config.js` ensures:
  1. `src/` remains 100% browser-pure with zero Node types.
  2. `npm run typecheck`, `npm run lint` (`strictTypeChecked --max-warnings 0`), `npm run format:check`, and `npm run test:coverage` validate every Android security script and CI workflow contract deterministically without JDK or Android SDK.
- **Gradle cache nuance in CI**: When `android/` is generated dynamically during CI, `actions/setup-java@v4`'s built-in `cache: 'gradle'` fails/warns if run before `android/` exists. Using `actions/cache@v4` on `~/.gradle/caches` and `~/.gradle/wrapper` keyed on `package-lock.json` avoids that failure cleanly.

### Approaches & Trade-Offs (Key Product Owner Decisions)

| Decision | Option A | Option B | Recommendation |
|---|---|---|---|
| **1. `android/` Platform Strategy** | **Reproducible CI generation** (`npx cap add android` in GitHub Actions) + deterministic, unit-tested TypeScript security hardening & fail-closed self-audit (`scripts/android/hardenAndroidCli.ts`). `android/` stays gitignored. | **Version minimal `android/` in Git** (commit ~70 generated Gradle/Java/XML/mipmap files + binary `gradle-wrapper.jar` and run `npx cap sync android` in CI). | **Option A** — zero ~70-file native boilerplate polluting Git diffs or Windows OneDrive sync; automatic alignment with `@capacitor/android` upgrades; every security invariant (TLS, `usesCleartextTraffic="false"`, minimal permissions, zero secrets) is exhaustively unit-tested in Vitest AND enforced fail-closed in CI before Gradle compiles. Easy future migration to Option B if custom Kotlin plugins or adaptive launcher icons are ever needed. |
| **2. PR Trigger Scope** | `pull_request` runs **`quality-gates` only**; `push` to `main` and manual `workflow_dispatch` run **`quality-gates` → `build-android-apk`**. | Compile full Android APK on every `pull_request` commit too. | **Option A** — saves ~3–4 min of GitHub Actions runner time per PR push while still blocking broken PRs fail-closed, producing an APK automatically on every merge to `main`, and allowing 1-tap manual APK builds on any branch via `workflow_dispatch`. |
| **3. Optional Signed Release APK** | Always compile `quant-pulse-debug.apk`; additionally run `assembleRelease` ONLY if all 4 GitHub Secrets (`ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD`) are present, decoding to `/tmp` and deleting in `if: always()`. | Debug APK only (no release signing path). | **Option A** — works out-of-the-box with zero secrets configured (never fails when secrets are absent), while providing a production-ready Play Store / signed sideloading path the moment the PO adds GitHub Secrets. |
| **4. `CapacitorHttp` vs WebView `fetch`** | `plugins.CapacitorHttp.enabled = false` (keep native Chromium WebView `fetch`). | `plugins.CapacitorHttp.enabled = true` (global bridge monkey-patch). | **Option A** — preserves Core 3's strict 3s `AbortController` timeout and standard `network_security_config.xml` TLS checks. |
| **5. APK Versioning** | Inject `versionName` from `package.json` (`0.1.0`) and monotonically increasing `versionCode` from `GITHUB_RUN_NUMBER` during hardening. | Leave static Capacitor default `versionCode = 1`, `versionName = "1.0"`. | **Option A** — enables in-place APK upgrades on the PO's Android phone without uninstalling and losing local IndexedDB cache. |

### Risks
- **Gradle / Android SDK download time on cold CI runs**: Mitigated via `actions/cache@v4` for `~/.gradle/caches` and `~/.gradle/wrapper` plus `android-actions/setup-android@v3`.
- **Upstream Capacitor template drift changing `<application>` formatting or default permissions**: Mitigated by resilient XML patching + a mandatory **fail-closed post-hardening audit** (`auditHardenedAndroidProject`) that aborts CI with exit code `1` if `usesCleartextTraffic="false"`, `networkSecurityConfig="@xml/network_security_config"`, `allowBackup="false"`, or strict `INTERNET`-only permissions are not verified in the final files.
- **Secret exposure via shell interpolation in GitHub Actions**: Mitigated by binding secrets strictly via `env:` blocks (never `${{ secrets.* }}` inside `run:` scripts), decoding keystore to `/tmp` with `chmod 600`, reading signing credentials via `System.getenv(...)` in Gradle, and removing `/tmp` keystore in an `if: always()` cleanup step.
- **Prettier / ESLint friction on new `.yml` and `scripts/**/*.ts` files**: Mitigated by explicitly wiring `tsconfig.node.json`, `eslint.config.js`, `.prettierignore`, and `.gitignore`, and validating all 4 local gates (`typecheck`, `lint`, `format:check`, `test:coverage`).

### Ready for Proposal
Yes — architecture, Capacitor 8 toolchain requirements, security controls, and Strict TDD contract testing strategy are fully validated against the real repository.
