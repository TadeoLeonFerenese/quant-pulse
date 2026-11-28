# Proposal: Automated Android APK Build & Security Hardening Pipeline (`android-ci-build`)

## Intent
Enable the Product Owner to build, verify, and download an installable Android `.apk` (`quant-pulse-debug.apk`, plus optional signed `quant-pulse-release.apk`) of Quant-Pulse directly onto an Android phone from **GitHub Actions** — with **zero Android Studio, JDK, or emulator installed locally** — while enforcing Quant-Pulse's non-negotiable security baseline: fail-closed CI quality gates, strict HTTPS/TLS anti-MitM protection (`usesCleartextTraffic="false"` + `network_security_config.xml`), minimal Android permissions (`INTERNET` only), and zero hardcoded secrets or keystores.

## Scope

### In Scope
- **Capacitor 8 Android Runtime Alignment**:
  - Add `@capacitor/android: "^8.6.3"` to `package.json` aligned strictly with existing `@capacitor/core: "^8.6.3"` and `@capacitor/cli: "^8.6.3"`.
- **Hardened `capacitor.config.ts`**:
  - Enforce `appId: 'com.quantpulse.app'`, `appName: 'Quant-Pulse'`, `webDir: 'dist'`, `backgroundColor: '#020617'`, `zoomEnabled: false`, `loggingBehavior: 'none'`.
  - Enforce `server: { hostname: 'localhost', androidScheme: 'https', cleartext: false, allowNavigation: [] }` (explicitly forbidding `server.url` and cleartext).
  - Enforce `android: { allowMixedContent: false, webContentsDebuggingEnabled: false, useLegacyBridge: false, backgroundColor: '#020617' }`.
  - Configure `plugins: { CapacitorHttp: { enabled: false }, SystemBars: { insetsHandling: 'css', initialViewportFitValueHint: 'cover', style: 'DARK' } }`.
- **Deterministic Android Security Hardening & Fail-Closed Audit (`scripts/android/`)**:
  - `scripts/android/androidSecurity.ts`: Pure, zero-dependency TypeScript functions (compatible with Node 22.18+/24 native TS execution and Vitest) that:
    - Generate `res/xml/network_security_config.xml` (`cleartextTrafficPermitted="false"`, system CAs only, zero user CAs).
    - Harden `AndroidManifest.xml` (`android:usesCleartextTraffic="false"`, `android:networkSecurityConfig="@xml/network_security_config"`, `android:allowBackup="false"`, strictly validating `INTERNET`-only permissions and failing closed on any invasive permission).
    - Patch `android/app/build.gradle` with monotonic `versionCode` / `versionName` and env-driven optional `signingConfigs.release` (zero hardcoded credentials).
    - Run `auditHardenedAndroidProject(...)` as a fail-closed post-check returning structured violations.
    - Orchestrate filesystem execution (`hardenAndroidProjectDirectory`) idempotently.
  - `scripts/android/hardenAndroidCli.ts`: Thin CLI invoked by GitHub Actions right after `npx cap add android` and before `./gradlew assembleDebug` (`node scripts/android/hardenAndroidCli.ts --project-dir android`).
- **GitHub Actions CI/CD Pipeline (`.github/workflows/android-apk.yml`)**:
  - Top-level least-privilege `permissions: { contents: read }` and `concurrency` cancellation.
  - Triggers: `push` to `main`, `pull_request` to `main`, and manual `workflow_dispatch`.
  - **Job 1 (`quality-gates`)**: Node 24 LTS → `npm ci` → `npm run typecheck` → `npm run lint` → `npm run format:check` → `npm run test:coverage` (100% math gate). Fail-closed: any failure blocks APK compilation.
  - **Job 2 (`build-android-apk`, `needs: quality-gates`, `if: github.event_name != 'pull_request'`)**: Node 24 + Java 21 (`temurin`) + Android SDK (`android-actions/setup-android@v3`) + Gradle cache (`actions/cache@v4`) → `npm ci` → `npx vite build` (CI-only; never run locally) → `npx cap add android` → `node scripts/android/hardenAndroidCli.ts --project-dir android` → `./gradlew assembleDebug --no-daemon` → upload `quant-pulse-debug.apk` via `actions/upload-artifact@v4` (`retention-days: 30`, `if-no-files-found: error`, versioned artifact name).
  - **Optional Signed Release Path**: If all 4 GitHub Secrets (`ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD`) are configured via `env:`, decode keystore to `/tmp/quant-pulse-release.jks` (`chmod 600`), run `./gradlew assembleRelease --no-daemon`, upload `quant-pulse-release.apk`, and delete `/tmp/quant-pulse-release.jks` in an `if: always()` step. If secrets are absent, skip gracefully without failing.
- **Tooling Compatibility & Documentation**:
  - Update `tsconfig.node.json` (`include` `scripts/**/*.ts`), `eslint.config.js` (ignore `android/**`, `artifacts/**`; add `globals.node` for `scripts/**/*.ts`), `.prettierignore` (add `android/`, `artifacts/`), `.gitignore` (ignore `android/`, `artifacts/`, `*.apk`, `*.aab`, `*.keystore`, `*.jks`).
  - Update `README.md` with step-by-step instructions to download and install `quant-pulse-debug.apk` from GitHub Actions onto an Android phone (and optional Release signing secret setup).
- **Strict TDD Contract Test Suite (`scripts/android/*.test.ts` — zero JDK required locally)**:
  - `scripts/android/capacitorConfig.test.ts`
  - `scripts/android/androidSecurity.test.ts`
  - `scripts/android/androidWorkflow.test.ts`

### Out of Scope
- Committing the generated `android/` native folder to Git (reproducible CI generation is recommended; can be revisited if custom Kotlin plugins are ever introduced).
- Automated Google Play Store publishing (`fastlane` / Play Console API).
- iOS / Xcode / macOS CI builds.
- Custom native Kotlin/Java plugins, push notifications, or wallet/custody functionality (permanently forbidden by `AGENT.md`).

## Capabilities

### New Capabilities
- `android-ci-build`: Hardened Capacitor 8 Android configuration, deterministic fail-closed Android security patcher/auditor (`usesCleartextTraffic="false"`, `network_security_config.xml`, `allowBackup="false"`, `INTERNET`-only permissions, env-driven optional signing), fail-closed GitHub Actions CI/CD workflow producing downloadable `quant-pulse-debug.apk` (and optional signed `quant-pulse-release.apk`), and deterministic Vitest contract tests runnable without JDK or Android Studio.

### Modified Capabilities
- `dev-tooling` (additive): extend `tsconfig.node.json`, `eslint.config.js`, `.prettierignore`, and `.gitignore` to strictly typecheck and lint `scripts/**/*.ts` while keeping `src/` pure browser-only and `android/` ignored locally.

## Approach
Strict **TDD (Red → Green → Refactor)**:
1. Install `@capacitor/android@^8.6.3` and update tooling configs (`tsconfig.node.json`, `eslint.config.js`, `.prettierignore`, `.gitignore`).
2. **RED → GREEN** on `capacitor.config.ts` hardening via `scripts/android/capacitorConfig.test.ts`.
3. **RED → GREEN** on deterministic Android security patching, Gradle versioning/signing, and fail-closed post-audit (`scripts/android/androidSecurity.ts` + `hardenAndroidCli.ts`) via `scripts/android/androidSecurity.test.ts` (including temp-dir end-to-end tests).
4. **RED → GREEN** on `.github/workflows/android-apk.yml` via `scripts/android/androidWorkflow.test.ts`.
5. Update `README.md` and run all local quality gates (`npm run typecheck`, `npm run lint`, `npm run format:check`, `npm run test:coverage`) — **NEVER running `npm run build` locally**.

## Affected Areas
| Area | Impact | Description |
|---|---|---|
| `package.json` & `package-lock.json` | Modify | Add `@capacitor/android: "^8.6.3"` aligned with `@capacitor/core` and `@capacitor/cli` |
| `capacitor.config.ts` | Modify | Harden HTTPS scheme, disable cleartext/mixed content/WebView debugging/legacy bridge/navigation escape, enable `SystemBars` CSS insets |
| `scripts/android/androidSecurity.ts` | New | Pure XML/Manifest/Gradle security patcher, fail-closed auditor, and filesystem orchestrator |
| `scripts/android/hardenAndroidCli.ts` | New | Node 22+/24 native TS CLI executed in CI after `npx cap add android` |
| `scripts/android/capacitorConfig.test.ts` | New | Deterministic Vitest contract tests for `capacitor.config.ts` |
| `scripts/android/androidSecurity.test.ts` | New | Exhaustive Vitest unit + temp-dir integration tests for Android security hardening & fail-closed audit |
| `scripts/android/androidWorkflow.test.ts` | New | Deterministic Vitest contract tests validating `.github/workflows/android-apk.yml` and zero-secret guarantees |
| `.github/workflows/android-apk.yml` | New | Fail-closed two-job CI/CD pipeline (`quality-gates` → `build-android-apk`) |
| `tsconfig.node.json` | Modify | Include `scripts/**/*.ts` under strict Node TypeScript checks |
| `eslint.config.js` | Modify | Ignore `android/**` and `artifacts/**`; apply `globals.node` to `scripts/**/*.ts` |
| `.prettierignore` & `.gitignore` | Modify | Ignore `android/`, `artifacts/`, `*.apk`, `*.aab` (preserving `*.keystore`, `*.jks`) |
| `README.md` | Modify | Document APK download from GitHub Actions and optional Release signing secrets |

## Risks
| Risk | Likelihood | Mitigation |
|---|---|---|
| Upstream Capacitor 8 template changes `AndroidManifest.xml` layout | Low | Resilient XML attribute insertion/override + mandatory fail-closed `auditHardenedAndroidProject` aborting CI on any mismatch |
| GitHub Actions `setup-android` or Gradle timeout on cold cache | Low | Use `android-actions/setup-android@v3` + `actions/cache@v4` on `~/.gradle/caches` and `~/.gradle/wrapper` |
| Accidental secret exposure in logs or Gradle files | Low | Pass secrets strictly via `env:`, never interpolate `${{ secrets.* }}` into `run:` shell scripts, use `System.getenv(...)` in Gradle, and wipe `/tmp/quant-pulse-release.jks` in `if: always()` |
| Breaking local `typecheck`, `lint`, or `format:check` with Node scripts or YAML | Med | Isolate `scripts/**/*.ts` strictly in `tsconfig.node.json` (zero Node types in `src/`), lint with `globals.node`, and format YAML with Prettier |
| App built from failing tests or coverage regressions | Low | Job `build-android-apk` strictly declares `needs: quality-gates` (fail-closed CI) |

## Rollback Plan
All changes will be developed on feature branch `feat/android-ci-build` branched from `main`. Zero files in `src/` are modified, preserving 100% of existing application behavior and IndexedDB compatibility. Rolling back requires only reverting the merge commit (`git revert -m 1 <sha>`) or deleting `.github/workflows/android-apk.yml`, `scripts/android/`, reverting `capacitor.config.ts` / config files, and removing `@capacitor/android` from `package.json` (`npm install`). No external infrastructure, database schema, or secret state is mutated.

## Dependencies
- Existing verified codebase on `main` (130 tests passing, `src/domain/math/**` at 100% coverage).
- npm package `@capacitor/android@^8.6.3`.
- GitHub Actions `ubuntu-latest` runners (free tier for public/private repos).

## Success Criteria
- [ ] Strict TDD RED → GREEN → REFACTOR followed across all phases
- [ ] `@capacitor/android` installed and version-aligned (`^8.6.3`) with `@capacitor/core` and `@capacitor/cli`
- [ ] `capacitor.config.ts` hardened (`androidScheme: 'https'`, `cleartext: false`, `allowNavigation: []`, `allowMixedContent: false`, `webContentsDebuggingEnabled: false`, `useLegacyBridge: false`, `CapacitorHttp.enabled: false`, `SystemBars` configured)
- [ ] Deterministic Android hardening + fail-closed post-audit verified in Vitest (`usesCleartextTraffic="false"`, `cleartextTrafficPermitted="false"`, `allowBackup="false"`, `INTERNET`-only permissions, zero hardcoded secrets, monotonic `versionCode`/`versionName`)
- [ ] `.github/workflows/android-apk.yml` verified in Vitest (`contents: read`, `quality-gates` → `build-android-apk`, Node 24 + Java 21, `npx vite build`, `npx cap add android`, hardening gate, `./gradlew assembleDebug`, optional secret-gated `assembleRelease` with `always()` cleanup, `actions/upload-artifact@v4` with retention & `if-no-files-found: error`)
- [ ] All local quality gates pass with exit `0` (NEVER `npm run build` locally): `npm run typecheck`, `npm run lint`, `npm run format:check`, `npm run test:coverage` (100/100/100/100% on `src/domain/math/**`)
