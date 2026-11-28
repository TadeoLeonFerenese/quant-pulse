# Design: Automated Android APK Build & Security Hardening Pipeline (`android-ci-build`)

## Technical Approach

Quant-Pulse remains a **100% client-only analytical application** with zero custom native Java/Kotlin code, zero custody, and zero embedded secrets. Instead of committing ~70 boilerplate Capacitor/Gradle files into Git (and syncing them through Windows OneDrive), the Android native project is **generated reproducibly in GitHub Actions** (`npx cap add android`) from the locked `@capacitor/android@^8.6.3` template and immediately passed through a **deterministic, unit-tested TypeScript security hardener and fail-closed self-auditor** (`scripts/android/hardenAndroidCli.ts`) before Gradle compiles `quant-pulse-debug.apk` (and an optional secret-gated `quant-pulse-release.apk`).

Because both local Node (`v22.20+`) and CI Node (`24 LTS`) natively execute erasable TypeScript, `scripts/android/` runs with **zero extra runtime dependencies** (`tsx`/`ts-node` unnecessary) and is strictly checked by `tsconfig.node.json`, ESLint `strictTypeChecked`, Prettier, and Vitest — without requiring JDK, Android Studio, or `npm run build` on the local machine.

## Architecture Decisions

| Topic | Options Considered | Tradeoff | Decision |
|---|---|---|---|
| `android/` native project lifecycle | **A:** Reproducible CI generation (`npx cap add android`) + deterministic TS hardening & fail-closed audit vs **B:** Version ~70 `android/` files + binary `gradle-wrapper.jar` in Git | Option B adds binary/boilerplate Git & OneDrive noise and manual Capacitor upgrade migrations; Option A adds ~4s to CI while keeping zero drift and 100% Vitest-verifiable security invariants | **Option A**: Generate `android/` in CI, harden & audit deterministically via `scripts/android/hardenAndroidCli.ts`, keep `android/` gitignored |
| CI fail-closed gating | **A:** Separate `quality-gates` job + `build-android-apk` (`needs: quality-gates`) vs **B:** Single monolithic job | Monolithic job downloads Android SDK/Gradle even when lint/typecheck/tests fail | **Option A**: Fast `quality-gates` fails early in ~30s; `build-android-apk` never starts on failing code |
| PR vs `main` build trigger | **A:** `quality-gates` on PR/push/dispatch; APK build on `push(main)` & `workflow_dispatch` vs **B:** Build APK on every PR commit | Building APK on every PR push burns runner minutes unnecessarily; manual `workflow_dispatch` still builds any branch on demand | **Option A**: `if: github.event_name != 'pull_request'` on `build-android-apk` |
| Gradle caching with generated `android/` | **A:** Explicit `actions/cache@v4` on `~/.gradle/caches` and `~/.gradle/wrapper` keyed on `package-lock.json` vs **B:** `setup-java` `cache: 'gradle'` | `setup-java`'s built-in Gradle cache fails/warns when `*.gradle` files don't exist at step runtime (before `cap add android`) | **Option A**: Explicit `actions/cache@v4` keyed on `hashFiles('package-lock.json')` |
| Network stack in Android WebView | **A:** `CapacitorHttp.enabled: false` (standard Chromium `fetch`) vs **B:** `CapacitorHttp.enabled: true` | `CapacitorHttp` monkey-patch breaks reliable native socket cancellation via `AbortController` (Core 3 3s timeout) | **Option A**: Keep `CapacitorHttp.enabled: false`; standard WebView `fetch` enforces `AbortController` and `network_security_config.xml` TLS |
| External link containment | **A:** `server.allowNavigation: []` vs **B:** Whitelisting third-party PIX wallet domains in WebView | Opening third-party wallet URLs inside the Capacitor WebView widens attack surface | **Option A**: `allowNavigation: []` forces all external `<a target="_blank" rel="noopener noreferrer">` links to open isolated in Android Chrome/system browser |
| Android 15/16 edge-to-edge (`targetSdk 36`) | **A:** Configure Capacitor 8 `plugins.SystemBars` (`insetsHandling: 'css'`, `initialViewportFitValueHint: 'cover'`, `style: 'DARK'`) vs **B:** Leave unconfigured | Android 15/16 enforces edge-to-edge; unconfigured WebViews risk status/gesture bar overlapping the `100dvh` header | **Option A**: Explicitly enable `SystemBars` CSS safe-area handling matching `index.html`'s `viewport-fit=cover` |
| Optional Release APK signing | **A:** Env-only GitHub Secrets decoded to `/tmp/quant-pulse-release.jks` (`chmod 600`) + Gradle `System.getenv(...)` + `if: always()` shred vs **B:** Hardcoded/committed signing properties | Hardcoding or `${{ secrets.* }}` shell interpolation violates `AGENT.md` zero-secrets rule | **Option A**: Zero secrets in repo or `build.gradle`; graceful skip when secrets are absent; guaranteed `/tmp` cleanup |
| Node script typing & linting isolation | **A:** Place Node scripts & contract tests in `scripts/android/` included ONLY in `tsconfig.node.json` vs **B:** Put them under `src/` | Putting `node:fs` code inside `src/` pollutes `tsconfig.app.json` (browser-only) | **Option A**: `src/` remains 100% pure browser; `scripts/**/*.ts` checked strictly by `tsconfig.node.json` + ESLint `globals.node` |

## Sequence Diagrams

### 1. Fail-Closed GitHub Actions CI → Android APK Delivery Pipeline

```mermaid
sequenceDiagram
    participant PO as Product Owner (Phone / GitHub)
    participant GHA as GitHub Actions (ubuntu-latest)
    participant QG as Job 1: quality-gates (Node 24)
    participant APK as Job 2: build-android-apk (Node 24 + JDK 21)
    participant Hard as hardenAndroidCli.ts (Fail-Closed)
    participant Gradle as Gradle 8.14 / AGP 8.13 (SDK 36)
    participant Art as GitHub Artifacts (upload-artifact@v4)

    PO->>GHA: Push to main / Pull Request / workflow_dispatch
    GHA->>QG: Start quality-gates (permissions: contents:read)
    QG->>QG: npm ci
    QG->>QG: npm run typecheck && npm run lint && npm run format:check
    QG->>QG: npm run test:coverage (100% math + Android/CI contracts)
    alt Any Quality Gate Fails
        QG-->>PO: Pipeline FAILS (fail-closed) — Job 2 NEVER starts
    else All Quality Gates Pass
        alt Event is pull_request
            QG-->>PO: PR Check Green (APK skipped to save minutes)
        else Event is push(main) OR workflow_dispatch
            QG->>APK: Trigger build-android-apk (needs: quality-gates)
            APK->>APK: setup-node@v4 (24) + setup-java@v4 (21) + setup-android@v3 + cache Gradle
            APK->>APK: npm ci && npx vite build (CI-only dist/)
            APK->>APK: npx cap add android
            APK->>Hard: node scripts/android/hardenAndroidCli.ts --project-dir android
            Hard->>Hard: Write res/xml/network_security_config.xml (cleartext=false, system CAs)
            Hard->>Hard: Patch AndroidManifest.xml (usesCleartextTraffic=false, allowBackup=false, INTERNET-only)
            Hard->>Hard: Patch app/build.gradle (versionCode/versionName + env-only release signing)
            Hard->>Hard: auditHardenedAndroidProject()
            alt Security Audit Detects Violation
                Hard-->>PO: Exit 1 (fail-closed) — Gradle NEVER runs
            else Security Audit Passes
                APK->>Gradle: ./gradlew assembleDebug --no-daemon
                Gradle-->>APK: app-debug.apk -> artifacts/quant-pulse-debug.apk
                APK->>Art: upload-artifact@v4 (retention: 30d, if-no-files-found: error)
                opt All 4 ANDROID_KEYSTORE_* Secrets Configured (env-only)
                    APK->>APK: Decode base64 keystore -> /tmp/quant-pulse-release.jks (chmod 600)
                    APK->>Gradle: ./gradlew assembleRelease --no-daemon (reads System.getenv)
                    Gradle-->>APK: app-release.apk -> artifacts/quant-pulse-release.apk
                    APK->>Art: upload-artifact@v4 (quant-pulse-release.apk, retention: 30d)
                end
                APK->>APK: [if: always()] rm -f /tmp/quant-pulse-release.jks
                Art-->>PO: Download quant-pulse-debug.apk directly on Android phone
            end
        end
    end
```

### 2. Deterministic Hardening & Fail-Closed Self-Audit Flow (`scripts/android/`)

```mermaid
sequenceDiagram
    participant CLI as hardenAndroidCli.ts
    participant Sec as androidSecurity.ts
    participant FS as android/ Filesystem

    CLI->>FS: Read package.json version + GITHUB_RUN_NUMBER
    CLI->>Sec: hardenAndroidProjectDirectory(projectDir, { versionCode, versionName })
    Sec->>FS: Read AndroidManifest.xml & app/build.gradle
    Sec->>Sec: buildNetworkSecurityConfigXml()
    Sec->>Sec: hardenAndroidManifestXml(rawManifest) [allowlist INTERNET only]
    Sec->>Sec: patchAppBuildGradle(rawGradle, version + env signing)
    Sec->>FS: Write res/xml/network_security_config.xml, AndroidManifest.xml, app/build.gradle
    Sec->>FS: Re-read written files from disk
    Sec->>Sec: auditHardenedAndroidProject(manifest, netSec, gradle)
    alt violations.length > 0
        Sec-->>CLI: Throw AndroidSecurityError(violations)
        CLI-->>CLI: stderr report + process.exit(1)
    else violations.length === 0
        Sec-->>CLI: Return HardeningSummary { ok: true }
        CLI-->>CLI: stdout summary + process.exit(0)
    end
```

## Key Contracts (Closed Types — Zero `any`)

```ts
// scripts/android/androidSecurity.ts

export const ALLOWED_ANDROID_PERMISSIONS = [
  'android.permission.INTERNET',
] as const;

export type AllowedAndroidPermission = (typeof ALLOWED_ANDROID_PERMISSIONS)[number];

export interface AndroidVersionMetadata {
  readonly versionCode: number;
  readonly versionName: string;
}

export interface AndroidSecurityAuditResult {
  readonly ok: boolean;
  readonly violations: readonly string[];
}

export interface HardenedProjectSummary {
  readonly manifestPath: string;
  readonly networkSecurityConfigPath: string;
  readonly appBuildGradlePath: string;
  readonly versionCode: number;
  readonly versionName: string;
  readonly permissions: readonly AllowedAndroidPermission[];
}

export class AndroidSecurityError extends Error {
  public readonly violations: readonly string[];
  public constructor(message: string, violations: readonly string[]);
}

export function buildNetworkSecurityConfigXml(): string;
export function extractAndroidPermissions(manifestXml: string): readonly string[];
export function hardenAndroidManifestXml(manifestXml: string): string;
export function patchAppBuildGradle(
  gradleContent: string,
  version: AndroidVersionMetadata,
): string;
export function auditHardenedAndroidProject(params: {
  readonly manifestXml: string;
  readonly networkSecurityConfigXml: string;
  readonly appBuildGradle: string;
}): AndroidSecurityAuditResult;
export function hardenAndroidProjectDirectory(
  projectDir: string,
  version: AndroidVersionMetadata,
): HardenedProjectSummary;
```

### Hardened `capacitor.config.ts` Contract

```ts
import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.quantpulse.app',
  appName: 'Quant-Pulse',
  webDir: 'dist',
  backgroundColor: '#020617',
  zoomEnabled: false,
  loggingBehavior: 'none',
  server: {
    hostname: 'localhost',
    androidScheme: 'https',
    cleartext: false,
    allowNavigation: [],
  },
  android: {
    backgroundColor: '#020617',
    allowMixedContent: false,
    webContentsDebuggingEnabled: false,
    useLegacyBridge: false,
  },
  plugins: {
    CapacitorHttp: {
      enabled: false,
    },
    SystemBars: {
      insetsHandling: 'css',
      initialViewportFitValueHint: 'cover',
      style: 'DARK',
    },
  },
};

export default config;
```

### Generated `network_security_config.xml` Contract

```xml
<?xml version="1.0" encoding="utf-8"?>
<network-security-config>
  <base-config cleartextTrafficPermitted="false">
    <trust-anchors>
      <certificates src="system" />
    </trust-anchors>
  </base-config>
</network-security-config>
```

### Env-Driven Release Signing Block Injected into `android/app/build.gradle`

```groovy
// QUANT_PULSE_ENV_SIGNING_START
android {
    signingConfigs {
        release {
            def ksPath = System.getenv("ANDROID_KEYSTORE_PATH")
            if (ksPath != null && !ksPath.trim().isEmpty()) {
                storeFile file(ksPath)
                storePassword System.getenv("ANDROID_KEYSTORE_PASSWORD")
                keyAlias System.getenv("ANDROID_KEY_ALIAS")
                keyPassword System.getenv("ANDROID_KEY_PASSWORD")
            }
        }
    }
    buildTypes {
        release {
            if (System.getenv("ANDROID_KEYSTORE_PATH") != null && !System.getenv("ANDROID_KEYSTORE_PATH").trim().isEmpty()) {
                signingConfig signingConfigs.release
            }
        }
    }
}
// QUANT_PULSE_ENV_SIGNING_END
```

> Marker comments (`QUANT_PULSE_ENV_SIGNING_START` / `END`) guarantee strict idempotency if the hardener is executed more than once on the same project directory, while keeping **zero secret literals** in `build.gradle`.

## File Changes

| File | Action | Description |
|---|---|---|
| `package.json` & `package-lock.json` | Modify | Add `@capacitor/android: "^8.6.3"` |
| `capacitor.config.ts` | Modify | Production-hardened HTTPS/TLS, WebView isolation, and Android 15/16 `SystemBars` config |
| `scripts/android/androidSecurity.ts` | Create | Pure XML/Manifest/Gradle security patcher, fail-closed auditor, and filesystem orchestrator |
| `scripts/android/hardenAndroidCli.ts` | Create | Executable Node 22+/24 native TS CLI invoked by GitHub Actions |
| `scripts/android/capacitorConfig.test.ts` | Create | Vitest contract tests for `capacitor.config.ts` & `@capacitor/*` version alignment |
| `scripts/android/androidSecurity.test.ts` | Create | Exhaustive Vitest unit & temp-dir tests for manifest hardening, network security config, Gradle patching, idempotency, and fail-closed violation detection |
| `scripts/android/androidWorkflow.test.ts` | Create | Deterministic Vitest contract tests validating `.github/workflows/android-apk.yml` structure, fail-closed gating, secret safety, and zero hardcoded secrets |
| `.github/workflows/android-apk.yml` | Create | Fail-closed 2-job GitHub Actions workflow (`quality-gates` → `build-android-apk`) |
| `tsconfig.node.json` | Modify | Include `scripts/**/*.ts` under strict Node TypeScript checks |
| `eslint.config.js` | Modify | Ignore `android/**` and `artifacts/**`; add `globals.node` config block for `scripts/**/*.ts` |
| `.prettierignore` | Modify | Add `android/` and `artifacts/` |
| `.gitignore` | Modify | Ignore `android/`, `artifacts/`, `*.apk`, `*.aab` (keeping `*.keystore`, `*.jks`) |
| `README.md` | Modify | Add APK download guide (GitHub Actions → Android phone) and optional Release signing secret documentation |

## Testing Strategy

| Layer | What to Test | Approach |
|---|---|---|
| Config Contracts (`capacitorConfig.test.ts`) | `appId`, `appName`, `webDir`, `androidScheme === 'https'`, `cleartext === false`, `allowNavigation` empty, `allowMixedContent === false`, `webContentsDebuggingEnabled === false`, `useLegacyBridge === false`, `CapacitorHttp.enabled === false`, `SystemBars`, zero hardcoded secrets, `@capacitor/*` `^8.6.3` alignment | Vitest (imports real `capacitor.config.ts` & reads `package.json`) |
| Android Security Hardener (`androidSecurity.test.ts`) | `buildNetworkSecurityConfigXml`, `hardenAndroidManifestXml` (injection, override `true -> false`, idempotency, missing `<application>`, missing `INTERNET`, invasive permissions rejected), `patchAppBuildGradle` (valid/invalid versionCode & versionName, idempotent env-only signing), `auditHardenedAndroidProject` (all violation modes), end-to-end temp-dir `hardenAndroidProjectDirectory` | Vitest + `node:fs` temp directory (`os.tmpdir()`) |
| CI Workflow Contracts (`androidWorkflow.test.ts`) | `.github/workflows/android-apk.yml` top-level `contents: read`, triggers (`push`, `pull_request`, `workflow_dispatch`), `quality-gates` commands, `build-android-apk` `needs: quality-gates`, Node 24 + Java 21, `npx vite build`, `npx cap add android`, `hardenAndroidCli.ts`, `./gradlew assembleDebug`, `actions/upload-artifact@v4` (`quant-pulse-debug.apk`, `retention-days`, `if-no-files-found: error`), env-only release secrets with zero `${{ secrets.* }}` inside `run:`, `if: always()` `/tmp` keystore cleanup, repo-wide hardcoded secret scan across config/scripts/workflow | Vitest reading actual `.github/workflows/android-apk.yml` & config files |
| Regression & Existing Suites | All 130+ existing tests + `100/100/100/100%` coverage on `src/domain/math/**` + `typecheck` + `lint` + `format:check` | `npm run typecheck`, `npm run lint`, `npm run format:check`, `npm run test:coverage` (NEVER `npm run build` locally) |

## Migration / Rollout

1. Merge `feat/android-ci-build` into `main` after all local quality gates pass.
2. GitHub Actions automatically triggers `.github/workflows/android-apk.yml` on `push` to `main`.
3. Verify `quality-gates` succeeds and `build-android-apk` publishes `quant-pulse-debug-v0.1.0-r<N>` containing `quant-pulse-debug.apk`.
4. Download the artifact zip on Android, extract `quant-pulse-debug.apk`, install ("Instalar apps desconocidas" enabled once for browser/Files), and verify live Macro, Crypto (incl. ADA), PIX, and Carry Simulator behavior.
5. (Optional, anytime later) Add the 4 `ANDROID_KEYSTORE_*` GitHub Repository Secrets to automatically generate signed `quant-pulse-release.apk` artifacts alongside the debug APK.

## Open Questions

To confirm with the Product Owner before Phase 1 implementation:
1. **`android/` strategy (Option A vs Option B)**: Confirm **Option A (reproducible CI generation via `npx cap add android` + deterministic unit-tested security hardening script, `android/` gitignored)** vs committing the ~70-file `android/` scaffold into Git.
2. **PR build scope**: Confirm `pull_request` runs **`quality-gates` only** while `push` to `main` and manual `workflow_dispatch` compile & upload the `.apk`.
3. **Optional Release Signing**: Confirm including the non-blocking optional `assembleRelease` path gated by GitHub Secrets (`ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD`) so debug APKs work immediately with zero secrets and release APKs activate automatically whenever secrets are added.
