# Tasks: Automated Android APK Build & Security Hardening Pipeline (`android-ci-build` — Strict TDD)

## Phase 1: Infrastructure, Dependency Alignment & Tooling Config

- [x] 1.1 Create feature branch `feat/android-ci-build` from `main`.
- [x] 1.2 Install `@capacitor/android@^8.6.3` (strictly aligned with `@capacitor/core` and `@capacitor/cli` `^8.6.3`) and verify `package.json` / `package-lock.json`.
- [x] 1.3 Update tooling configs to support `scripts/**/*.ts` cleanly without polluting `src/` (browser-only):
  - `tsconfig.node.json`: add `"scripts/**/*.ts"` to `"include"`.
  - `eslint.config.js`: add `'android/**'` and `'artifacts/**'` to `ignores`; add a `files: ['scripts/**/*.ts']` block with `globals: globals.node`.
  - `.prettierignore`: add `android/` and `artifacts/`.
  - `.gitignore`: ignore `android/`, `artifacts/`, `*.apk`, `*.aab` (retaining `*.keystore` and `*.jks`).

## Phase 2: Capacitor Hardening & Deterministic Android Security Core (RED → GREEN → REFACTOR)

- [x] 2.1 **RED → GREEN (Capacitor Production Hardening)**:
  - Write `scripts/android/capacitorConfig.test.ts` asserting `appId`, `appName`, `webDir`, `server.androidScheme === 'https'`, `server.cleartext === false`, `server.url === undefined`, `server.allowNavigation` empty, `android.allowMixedContent === false`, `android.webContentsDebuggingEnabled === false`, `android.useLegacyBridge === false`, `plugins.CapacitorHttp?.enabled === false`, `plugins.SystemBars?.insetsHandling === 'css'`, zero hardcoded keystore/API secrets, and `@capacitor/*` `^8.6.3` alignment in `package.json`.
  - Confirm RED failure, then harden `capacitor.config.ts` to reach GREEN.
- [x] 2.2 **RED → GREEN (Pure Android Security Patcher & Fail-Closed Auditor)**:
  - Write `scripts/android/androidSecurity.test.ts` covering:
    - `buildNetworkSecurityConfigXml()` (`cleartextTrafficPermitted="false"`, system CAs only, zero user CAs).
    - `hardenAndroidManifestXml()` (injects `usesCleartextTraffic="false"`, `networkSecurityConfig="@xml/network_security_config"`, `allowBackup="false"`; overwrites `true -> false`; idempotent; rejects missing `<application>`, missing `INTERNET`, or any invasive/non-allowlisted permission like `CAMERA`, `ACCESS_FINE_LOCATION`, `READ_CONTACTS`, `WRITE_EXTERNAL_STORAGE`).
    - `patchAppBuildGradle()` (updates `versionCode` & `versionName`, rejects invalid values, injects idempotent env-only `System.getenv(...)` release signing block with zero secret literals).
    - `auditHardenedAndroidProject()` (passes on valid hardened files; reports violations for cleartext allowed, user CA trust anchor, `allowBackup="true"`, disallowed permissions, or hardcoded password literals).
    - End-to-end temp-dir test of `hardenAndroidProjectDirectory()` on a realistic Capacitor 8 Android fixture (including idempotent second execution and fail-closed failure on tampered manifest).
  - Confirm RED failure, then implement `scripts/android/androidSecurity.ts` and thin Node 22+/24 native TS CLI `scripts/android/hardenAndroidCli.ts` to reach GREEN.

## Phase 3: GitHub Actions Fail-Closed CI/CD Workflow & Documentation (RED → GREEN → REFACTOR)

- [x] 3.1 **RED → GREEN (GitHub Actions Workflow Contract)**:
  - Write `scripts/android/androidWorkflow.test.ts` validating `.github/workflows/android-apk.yml`:
    - Top-level `permissions: contents: read` and `concurrency`.
    - Triggers: `push` (`main`), `pull_request`, and `workflow_dispatch`.
    - Job `quality-gates` (Node 24): `npm ci`, `npm run typecheck`, `npm run lint`, `npm run format:check`, `npm run test:coverage`.
    - Job `build-android-apk` (`needs: quality-gates`, skips PRs, Node 24, Java 21 `temurin`, `android-actions/setup-android@v3`, Gradle `actions/cache@v4`, `npx vite build`, `npx cap add android`, `node scripts/android/hardenAndroidCli.ts`, `./gradlew assembleDebug`, `actions/upload-artifact@v4` with `quant-pulse-debug.apk`, `retention-days`, and `if-no-files-found: error`).
    - Optional `assembleRelease` path gated by env-bound `ANDROID_KEYSTORE_*` secrets, zero `${{ secrets.* }}` interpolation inside `run:` shell scripts, `/tmp/quant-pulse-release.jks` decoded with `chmod 600`, and `if: always()` cleanup.
    - Zero hardcoded secret patterns across `.github/workflows/android-apk.yml`, `capacitor.config.ts`, and `scripts/android/`.
  - Confirm RED failure, then create `.github/workflows/android-apk.yml` to reach GREEN.
- [x] 3.2 Update `README.md` with clear instructions on triggering/downloading `quant-pulse-debug.apk` from GitHub Actions onto an Android phone, installing updates cleanly, and optionally configuring GitHub Secrets for signed `quant-pulse-release.apk` builds.

## Phase 4: Full Verification & Quality Gates

- [x] 4.1 Smoke-test `node scripts/android/hardenAndroidCli.ts` against a temporary fixture (outside repo, cleaned up immediately) to confirm Node native TS execution exits cleanly with code `0`.
- [x] 4.2 Run every local project quality gate (**NEVER `npm run build` locally**):
  - `npm run typecheck`
  - `npm run lint` (`--max-warnings 0`)
  - `npm run format:check`
  - `npm run test:coverage` (verify all existing + new Android/CI contract tests pass AND `100/100/100/100%` coverage on `src/domain/math/**`)
- [x] 4.3 Audit every scenario in `openspec/changes/android-ci-build/specs/android-ci-build/spec.md` against passing test evidence and `AGENT.md` rules.
