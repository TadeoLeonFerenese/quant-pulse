# android-ci-build Specification

## Purpose

Define the security, configuration, build automation, and deterministic testing requirements for compiling and delivering Quant-Pulse's Android `.apk` via GitHub Actions without requiring Android Studio, JDK, or an emulator on the developer's local machine — enforcing strict anti-MitM HTTPS transport, minimal Android permissions, zero hardcoded secrets, and fail-closed CI quality gates.

## Requirements

### Requirement: Capacitor 8 Android Dependency Alignment & Hardened Configuration

The project MUST declare `@capacitor/android` aligned on the same `^8.6.3` version range as `@capacitor/core` and `@capacitor/cli`.

`capacitor.config.ts` MUST enforce production-hardened Android WebView settings:
- `appId` MUST be `'com.quantpulse.app'`, `appName` MUST be `'Quant-Pulse'`, and `webDir` MUST be `'dist'`.
- `server.androidScheme` MUST be `'https'`.
- `server.cleartext` MUST be `false` (cleartext HTTP MUST NEVER be enabled).
- `server.url` MUST be `undefined` (bundled local web assets only; never a remote live-reload server).
- `server.allowNavigation` MUST be an empty array (`[]`) so third-party links (e.g. PIX wallets) open isolated in the external system browser rather than inside the Capacitor WebView.
- `android.allowMixedContent` MUST be `false`.
- `android.webContentsDebuggingEnabled` MUST be `false`.
- `android.useLegacyBridge` MUST be `false`.
- `loggingBehavior` SHOULD be `'none'` to prevent leaking analytics or simulator inputs to shared device Logcat.
- `plugins.CapacitorHttp.enabled` MUST be `false` so Core 3 `safeFetch.ts` retains native Chromium `AbortController` 3-second timeout semantics and `network_security_config.xml` TLS enforcement.
- `plugins.SystemBars` SHOULD configure `{ insetsHandling: 'css', initialViewportFitValueHint: 'cover', style: 'DARK' }` to handle Android 15/16 (`targetSdk = 36`) edge-to-edge safe areas cleanly.
- `capacitor.config.ts` MUST NOT contain hardcoded keystores, keystore passwords, API keys, or private credentials.

#### Scenario: Hardened Capacitor configuration satisfies all Android production security invariants
- GIVEN `capacitor.config.ts` is imported in the Vitest test runner
- WHEN inspecting its exported `CapacitorConfig` object
- THEN `appId` is `'com.quantpulse.app'`, `appName` is `'Quant-Pulse'`, and `webDir` is `'dist'`
- AND `server.androidScheme` is `'https'`, `server.cleartext` is `false`, `server.url` is `undefined`, and `server.allowNavigation` is `[]`
- AND `android.allowMixedContent` is `false`, `android.webContentsDebuggingEnabled` is `false`, and `android.useLegacyBridge` is `false`
- AND `plugins.CapacitorHttp?.enabled` is `false` and `plugins.SystemBars?.insetsHandling` is `'css'`
- AND `android.buildOptions` contains no hardcoded `keystorePassword`, `keystoreAliasPassword`, or `keystorePath`

#### Scenario: Capacitor core, CLI, and Android packages stay version-aligned
- GIVEN `package.json` is parsed in the test suite
- WHEN comparing `@capacitor/core`, `@capacitor/cli`, and `@capacitor/android`
- THEN all three packages are declared and share the exact `^8.6.3` version specifier

---

### Requirement: Deterministic Android Security Hardening & Fail-Closed Post-Audit

The repository MUST provide a deterministic, idempotent Android security hardening module (`scripts/android/androidSecurity.ts`) and CLI (`scripts/android/hardenAndroidCli.ts`) executed during CI after `npx cap add android` and before Gradle builds the APK.

The hardening process MUST enforce all of the following invariants:
1. **Strict Anti-MitM Network Security Config (`res/xml/network_security_config.xml`)**:
   - MUST declare `<base-config cleartextTrafficPermitted="false">`.
   - MUST trust ONLY system root CAs (`<certificates src="system" />`) and MUST NOT trust user-installed certificates (`src="user"`) or allow per-domain cleartext overrides.
2. **Hardened `AndroidManifest.xml`**:
   - `<application>` MUST set `android:usesCleartextTraffic="false"`.
   - `<application>` MUST set `android:networkSecurityConfig="@xml/network_security_config"`.
   - `<application>` MUST set `android:allowBackup="false"` to prevent unencrypted ADB extraction of local IndexedDB market snapshots.
   - If the upstream manifest contains `android:usesCleartextTraffic="true"` or `android:allowBackup="true"`, the hardener MUST overwrite them to `"false"`.
3. **Minimal Permissions Principle (Fail-Closed Allowlist)**:
   - `<uses-permission>` entries MUST contain `android.permission.INTERNET` and MUST NOT contain any permission outside the explicit allowlist (`['android.permission.INTERNET']`).
   - Presence of any disallowed permission (such as `CAMERA`, `ACCESS_FINE_LOCATION`, `ACCESS_COARSE_LOCATION`, `READ_CONTACTS`, `RECORD_AUDIO`, `READ_EXTERNAL_STORAGE`, `WRITE_EXTERNAL_STORAGE`, `READ_SMS`, or `SYSTEM_ALERT_WINDOW`) MUST cause hardening and post-audit to fail closed with a non-zero exit code.
4. **Monotonic Versioning & Zero-Secret Optional Release Signing (`android/app/build.gradle`)**:
   - `versionCode` MUST be patched to a positive integer (`>= 1`, sourced from `GITHUB_RUN_NUMBER` in CI) and `versionName` MUST match a valid semantic version string (sourced from `package.json`).
   - Release signing configuration in `build.gradle` MUST read keystore path, alias, and passwords exclusively from `System.getenv(...)` at build time and MUST NEVER embed credential literals in `build.gradle`.
5. **Fail-Closed Self-Audit**:
   - After writing hardened files, `auditHardenedAndroidProject` MUST re-read and validate `AndroidManifest.xml`, `network_security_config.xml`, and `app/build.gradle`. If ANY invariant is violated, the CLI MUST exit with non-zero status and abort the CI job before Gradle runs.

#### Scenario: Hardener transforms a default Capacitor 8 Android scaffold and passes fail-closed audit
- GIVEN a temporary directory containing a realistic Capacitor 8 `AndroidManifest.xml` (with `INTERNET` permission and no cleartext/networkSecurityConfig attributes) and `app/build.gradle` (`versionCode 1`, `versionName "1.0"`)
- WHEN `hardenAndroidProjectDirectory` runs with `{ versionCode: 42, versionName: '0.1.0' }`
- THEN `res/xml/network_security_config.xml` is created with `cleartextTrafficPermitted="false"` and `<certificates src="system" />` only
- AND `AndroidManifest.xml` contains `android:usesCleartextTraffic="false"`, `android:networkSecurityConfig="@xml/network_security_config"`, and `android:allowBackup="false"`
- AND `app/build.gradle` sets `versionCode 42`, `versionName "0.1.0"`, and env-driven `System.getenv(...)` release signing with zero literal passwords
- AND `auditHardenedAndroidProject` returns `{ ok: true, violations: [] }`
- AND running `hardenAndroidProjectDirectory` a second time is strictly idempotent (produces identical files with zero duplicate attributes or blocks)

#### Scenario: Hardener overrides insecure cleartext or allowBackup flags to false
- GIVEN an `AndroidManifest.xml` containing `android:usesCleartextTraffic="true"` and `android:allowBackup="true"`
- WHEN `hardenAndroidManifestXml` runs
- THEN both attributes are replaced with `"false"` and zero occurrences of `usesCleartextTraffic="true"` or `allowBackup="true"` remain

#### Scenario: Invasive or unexpected Android permission triggers fail-closed rejection
- GIVEN an `AndroidManifest.xml` declaring `android.permission.CAMERA` or `android.permission.ACCESS_FINE_LOCATION` in addition to `android.permission.INTERNET`
- WHEN `hardenAndroidManifestXml` or `auditHardenedAndroidProject` executes
- THEN hardening throws an `AndroidSecurityError` (and the auditor returns `ok: false` listing the disallowed permission) so CI aborts before compiling any APK

#### Scenario: Missing networkSecurityConfig, user CA trust anchor, or hardcoded secret fails audit
- GIVEN a tampered `network_security_config.xml` containing `<certificates src="user" />` or `cleartextTrafficPermitted="true"`, OR a `build.gradle` containing a literal `storePassword "secret123"`
- WHEN `auditHardenedAndroidProject` runs
- THEN it returns `{ ok: false, violations: [...] }` naming every detected security violation

---

### Requirement: Fail-Closed GitHub Actions CI/CD Pipeline for Android APK

The repository MUST define `.github/workflows/android-apk.yml` conforming to the following fail-closed security and delivery guarantees:
- **Least Privilege & Concurrency**:
  - Top-level `permissions` MUST be restricted to `contents: read`.
  - Workflow SHOULD define `concurrency` with `cancel-in-progress: true` scoped by `github.ref`.
- **Triggers**:
  - MUST trigger on `push` to `main`, `pull_request` to `main`, and manual `workflow_dispatch` (enabling 1-tap builds from GitHub web or mobile app).
- **Job 1 — `quality-gates` (Fail-Closed Gate)**:
  - MUST run on `ubuntu-latest` with Node `24`.
  - MUST execute `npm ci`, `npm run typecheck`, `npm run lint`, `npm run format:check`, and `npm run test:coverage` (enforcing 100% coverage in `src/domain/math/**`).
  - If any gate fails, the pipeline MUST terminate and MUST NOT execute `build-android-apk`.
- **Job 2 — `build-android-apk`**:
  - MUST declare `needs: quality-gates`.
  - SHOULD skip APK compilation on `pull_request` events (`if: github.event_name != 'pull_request'`) while running on `push` to `main` and manual `workflow_dispatch`.
  - MUST provision Node `24`, Java `21` (`temurin`), and Android SDK (`android-actions/setup-android@v3`), and SHOULD cache `~/.gradle/caches` and `~/.gradle/wrapper`.
  - MUST build the web bundle via `npx vite build` (CI-only; local dev NEVER runs `npm run build`), scaffold Android via `npx cap add android`, execute the deterministic security hardening & self-audit gate (`node scripts/android/hardenAndroidCli.ts --project-dir android`), and compile `./gradlew assembleDebug --no-daemon`.
  - MUST upload the compiled APK as `quant-pulse-debug.apk` using `actions/upload-artifact@v4` with an explicit versioned artifact name, explicit `retention-days` (e.g. `30`), and `if-no-files-found: error`.
- **Optional Signed Release APK (Zero-Failure When Unconfigured)**:
  - MAY compile `./gradlew assembleRelease --no-daemon` and upload `quant-pulse-release.apk` ONLY when all 4 GitHub Secrets (`ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD`) are configured.
  - When secrets are absent, the workflow MUST skip release compilation cleanly without failing the job.
  - Secrets MUST be bound strictly via step `env:` mappings and MUST NEVER be interpolated directly inside `run:` shell commands (`${{ secrets.* }}` inside `run:` is FORBIDDEN).
  - Any decoded temporary keystore file MUST be written outside the repository (`/tmp/quant-pulse-release.jks`, mode `600`) and MUST be deleted in a step with `if: always()`.
- **Zero Hardcoded Secrets**:
  - `.github/workflows/android-apk.yml`, `capacitor.config.ts`, and `scripts/android/**` MUST contain zero hardcoded passwords, tokens, private keys, or keystore binaries.

#### Scenario: Workflow enforces fail-closed quality gates prior to APK compilation
- GIVEN `.github/workflows/android-apk.yml` is read in the Vitest contract suite
- WHEN inspecting its jobs and steps
- THEN top-level `permissions` specifies `contents: read`
- AND triggers include `push` (`main`), `pull_request`, and `workflow_dispatch`
- AND job `quality-gates` runs `npm ci`, `npm run typecheck`, `npm run lint`, `npm run format:check`, and `npm run test:coverage`
- AND job `build-android-apk` declares `needs: quality-gates`, sets up Node `24` and Java `21`, runs `npx vite build`, `npx cap add android`, `node scripts/android/hardenAndroidCli.ts`, and `./gradlew assembleDebug`
- AND uploads `quant-pulse-debug.apk` via `actions/upload-artifact@v4` with `retention-days` and `if-no-files-found: error`

#### Scenario: Optional release signing uses env-only secret binding and guaranteed cleanup
- GIVEN `.github/workflows/android-apk.yml` includes the optional release APK path
- WHEN auditing secret handling in the workflow file
- THEN zero occurrences of `${{ secrets.` appear inside `run:` shell scripts
- AND release signing checks for all 4 `ANDROID_KEYSTORE_*` environment variables before invoking `assembleRelease`
- AND a cleanup step with `if: always()` removes `/tmp/quant-pulse-release.jks`

---

### Requirement: Local Developer Tooling Compatibility Without Android SDK or `npm run build`

Adding Android CI automation and hardening scripts MUST NOT degrade local development or require Android Studio, JDK, or `npm run build` locally:
- `tsconfig.app.json` MUST keep `src` free of Node.js type definitions.
- `tsconfig.node.json` MUST include `scripts/**/*.ts` under strict TypeScript settings (`strict`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`).
- `eslint.config.js` MUST ignore `android/**` and `artifacts/**` and lint `scripts/**/*.ts` with `strictTypeChecked` and `globals.node` at `--max-warnings 0`.
- `.prettierignore` and `.gitignore` MUST ignore `android/` and `artifacts/` (and `.gitignore` MUST ignore `*.apk`, `*.aab`, `*.keystore`, `*.jks`).
- All local validation gates (`npm run typecheck`, `npm run lint`, `npm run format:check`, `npm run test:coverage`) MUST exit with code `0` without installing JDK or running `npm run build`.

#### Scenario: Full local validation suite passes without JDK or Android Studio
- GIVEN a developer workstation with Node.js only (no `ANDROID_HOME` and no `java` binary)
- WHEN running `npm run typecheck`, `npm run lint`, `npm run format:check`, and `npm run test:coverage`
- THEN every command exits with code `0` with zero TypeScript errors, zero ESLint warnings, 100% Prettier conformance, all existing + Android contract tests passing, and `100/100/100/100%` coverage in `src/domain/math/**`
