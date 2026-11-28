# Verification Report: `android-ci-build` (`feat/android-ci-build`)

**Veredicto:** `[APPROVED]`
**Auditor:** Strict-Judge (Adversarial Re-Audit — Iteración 2)
**Rama auditada:** `feat/android-ci-build`

---

## 1. Resumen Ejecutivo

Tras el rechazo inicial por 3 bypasses reales de seguridad en `scripts/android/androidSecurity.ts`, Worker-Engineer corrigió los **3 hallazgos bloqueantes** y las **3 mejoras defense-in-depth** mediante TDD estricto (`+13` nuevos tests de regresión, total **`180/180`** tests en verde).

Todos los PoCs adversariales originales y nuevas variantes fueron re-ejecutados contra la implementación actual y **todos fueron neutralizados fail-closed**. Los 4 filtros obligatorios (`typecheck`, `lint --max-warnings 0`, `format:check`, `test:coverage` con `100/100/100/100%` en `src/domain/math/**`) pasan con `exit 0`, `src/` permanece 100% intacto sin tipos Node, y todos los escenarios Given/When/Then de `openspec/changes/android-ci-build/specs/android-ci-build/spec.md` tienen trazabilidad completa. Se emite **`[APPROVED]`**.

---

## 2. Resultados de Filtros Obligatorios

| Filtro | Comando | Estado | Evidencia |
| --- | --- | --- | --- |
| Compilación estricta | `npm run typecheck` | PASS (`exit 0`) | `tsc --noEmit && tsc -p tsconfig.node.json --noEmit` — 0 errores |
| Linter estricto | `npm run lint` | PASS (`exit 0`) | `eslint . --max-warnings 0` — 0 warnings, 0 errores (`scripts/android/*.ts` lintado con `tsconfig.node.json` + `globals.node`) |
| Formato | `npm run format:check` | PASS (`exit 0`) | `prettier --check .` (incluyendo `.github/workflows/android-apk.yml` y `scripts/android/*.ts`) |
| Tests & Cobertura | `npm run test:coverage` | PASS (`exit 0`) | `33/33` archivos, `180/180` tests en verde (`50` tests Android/CI); `src/domain/math/**` = **100% Stmts / 100% Branch / 100% Funcs / 100% Lines** |
| Smoke test Capacitor 8 | `node scripts/android/hardenAndroidCli.ts` + `@capacitor/cli` `loadConfig()` | PASS (`exit 0`) | Endurece `android-template.tar.gz` real y carga `capacitor.config.ts` en Node `v22.20.0` |
| Regla `npm run build` | N/A | CUMPLIDA | Nunca ejecutado localmente |

---

## 3. Verificación de Remediación de Hallazgos (Iteración 1 → Iteración 2)

| Hallazgo / Mejora | Archivo y Líneas | Estado | Verificación Adversarial (PoC Re-ejecutado) |
| --- | --- | --- | --- |
| **Hallazgo 1 (ALTA):** Single-quote XML, `<debug-overrides>` y CAs no-system en `auditHardenedAndroidProject` | `scripts/android/androidSecurity.ts:253-321` | RESOLVED | PoC1a (`src='user'`) → `ok: false` (1 violación); PoC1b (`<debug-overrides>` + `@raw/rogue_ca`) → `ok: false` (2 violaciones); PoC1c (`cleartextTrafficPermitted='true'`) → `ok: false` (1 violación) |
| **Hallazgo 2 (MEDIA-ALTA):** Comentario XML `<!-- <application> -->` previo en `hardenAndroidManifestXml` | `scripts/android/androidSecurity.ts:41, 107-126, 162-186` | RESOLVED | PoC2 (`<!-- c1 --><!-- <application allowBackup="true"> --><application allowBackup="true">`) → endurece únicamente el `<application>` vivo y pasa `auditHardenedAndroidProject` (`ok: true`) |
| **Hallazgo 3 (MEDIA):** Groovy `storePassword(...)`, `keyAlias(...)`, `storeFile = file(...)` / `new File(...)` | `scripts/android/androidSecurity.ts:336-352` | RESOLVED | PoC3a (`storeFile = file("my.jks")` + `storePassword("secret123")`) → `ok: false` (2 violaciones); PoC3b (`storeFile = new File('prod.keystore')` + `keyAlias('prod')`) → `ok: false` (2 violaciones) |
| **Mejora 1:** Deduplicación de `<uses-permission>` duplicados | `scripts/android/androidSecurity.ts:128-144` | RESOLVED | Doble `android.permission.INTERNET` devuelve `['android.permission.INTERNET']` (sin duplicados) |
| **Mejora 2:** Validación estricta `/^\d+$/` + `Number.isSafeInteger` para `GITHUB_RUN_NUMBER` | `scripts/android/hardenAndroidCli.ts:27-45` | RESOLVED | Test CLI real con `GITHUB_RUN_NUMBER="42abc"` → `exit 1` (`Invalid GITHUB_RUN_NUMBER`); `"42"` → `exit 0` |
| **Mejora 3:** Sanitización de whitespace en Base64 de keystore | `.github/workflows/android-apk.yml:122` | RESOLVED | `printf '%s' "$ANDROID_KEYSTORE_BASE64" \| tr -d '[:space:]' \| base64 --decode > /tmp/quant-pulse-release.jks` |

---

## 4. Auditoría de Seguridad Android, GitHub Actions y Tooling

- **Cero secretos hardcoded:** Verificado en `capacitor.config.ts`, `.github/workflows/android-apk.yml`, `scripts/android/*` y `package.json`.
- **Cero `${{ secrets.* }}` en `run:`:** Todos los 4 secrets opcionales `ANDROID_KEYSTORE_*` se inyectan exclusivamente vía `env:` (`.github/workflows/android-apk.yml:115-119`), con decodificación a `/tmp/quant-pulse-release.jks` (`chmod 600`) y borrado garantizado `if: always()` (líneas `142-144`).
- **Mínimo privilegio y concurrencia:** `permissions: contents: read` (líneas `3-4`) y `concurrency` por `github.ref` con `cancel-in-progress: true` (líneas `6-8`).
- **Fail-closed CI:** `build-android-apk` exige `needs: quality-gates` (línea `48`) y omite PRs (`if: github.event_name != 'pull_request'`, línea `49`).
- **Coherencia Capacitor 8:** Node `24`, Java `21` (`temurin`), `android-actions/setup-android@v3`, `actions/cache@v4` en `~/.gradle/caches` y `~/.gradle/wrapper` con clave sobre `hashFiles('package-lock.json')`, `npx vite build`, `npx cap add android`, `node scripts/android/hardenAndroidCli.ts --project-dir android`, `./gradlew assembleDebug --no-daemon`, `actions/upload-artifact@v4` con `retention-days: 30` y `if-no-files-found: error`.
- **Aislamiento de `src/` y anchors de ignore:** `src/` no tiene modificaciones ni tipos Node (`tsconfig.app.json:21,26`). `.gitignore:15-16` y `.prettierignore:5-6` anclan `/android/` y `/artifacts/` (verificado con `git check-ignore`), manteniendo `scripts/android/` versionado, formateado y lintado.

---

## 5. Trazabilidad 1 a 1 contra `spec.md` (Given/When/Then)

| Escenario Spec (`openspec/changes/android-ci-build/specs/android-ci-build/spec.md`) | Estado | Evidencia |
| --- | --- | --- |
| **Hardened Capacitor configuration satisfies all Android production security invariants** | PASS | `capacitor.config.ts:1-34` + `scripts/android/capacitorConfig.test.ts` (6/6 PASS) |
| **Capacitor core, CLI, and Android packages stay version-aligned** | PASS | `package.json:17-18,26` (`^8.6.3`) + `package-lock.json` (`8.6.3` en los 3 paquetes) |
| **Hardener transforms a default Capacitor 8 Android scaffold and passes fail-closed audit** | PASS | `scripts/android/androidSecurity.test.ts` + smoke test sobre `android-template.tar.gz` real |
| **Hardener overrides insecure cleartext or allowBackup flags to false** | PASS | `scripts/android/androidSecurity.ts:146-187` + tests con atributos inseguros y comentarios XML previos |
| **Invasive or unexpected Android permission triggers fail-closed rejection** | PASS | Allowlist `['android.permission.INTERNET']`, 9 permisos invasivos + CLI fail-closed verificados |
| **Missing networkSecurityConfig, user CA trust anchor, or hardcoded secret fails audit** | PASS | `scripts/android/androidSecurity.ts:239-358` + tests de comillas simples/dobles, `<debug-overrides>`, `@raw/...`, `<certificates />` y sintaxis Groovy |
| **Workflow enforces fail-closed quality gates prior to APK compilation** | PASS | `.github/workflows/android-apk.yml:1-112` + `scripts/android/androidWorkflow.test.ts` (7/7 PASS) |
| **Optional release signing uses env-only secret binding and guaranteed cleanup** | PASS | `.github/workflows/android-apk.yml:113-144` + validación AST/línea de bloques `run:` |
| **Full local validation suite passes without JDK or Android Studio** | PASS | 4 gates locales en `exit 0` (`180/180` tests, `100/100/100/100%` en `src/domain/math/**`) |

---

## 6. Estado de Tarea `4.3`

Tarea `4.3` marcada `[x]` en `openspec/changes/android-ci-build/tasks.md` y `npm run format:check` re-verificado en `exit 0`.
