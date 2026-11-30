# Quant-Pulse

Plataforma móvil (Android vía Capacitor) y web de inteligencia cuantitativa, arbitraje macro (Dólar / Tasas) y detección probabilística de riesgo en criptoactivos.

> **Seguridad ante todo:** Quant-Pulse es un sistema **100% analítico y client-only**. **NO es una wallet**, no custodia llaves privadas ni ejecuta órdenes con fondos del usuario. Opera bajo política **fail-closed**: ante anomalías estadísticas (`>4σ` en `<1s`), datos vencidos (`>10 min`) o desconexión, bloquea automáticamente las recomendaciones.

---

## Estado actual (`main`)

| Módulo                               | Estado   | Cobertura / Tests                                                                                                                                                            | Spec                                      |
| ------------------------------------ | -------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------- |
| Scaffolding & Tooling                | ✅ Listo | Vite 8 · React 19 · TS 6 estricto · Tailwind 4 · Vitest 5 · ESLint 10                                                                                                        | `openspec/specs/dev-tooling/spec.md`      |
| **Núcleo 3 — Integridad y Fallback** | ✅ Listo | `outlierGuard` **100%**, `safeFetch` HTTPS + timeout 3s + Zod, caché IndexedDB SWR, `IntegrityBadge`                                                                         | `openspec/specs/data-integrity/spec.md`   |
| **Núcleo 1 — Arbitraje Macro**       | ✅ Listo | `macroArbitrage` **100%** (MEP/CCL/Blue/Cripto, carry trade TNA/TEA neto, Z-Score 30/90d `\|Z\| > 2.0`), adaptador DolarApi                                                  | `openspec/specs/macro-arbitrage/spec.md`  |
| **Núcleo 2 — Riesgo Cripto**         | ✅ Listo | `cryptoRisk` **100%** (3 regímenes, funding/OI squeeze, VaR 95/99 paramétrico + histórico, `R:R > 2.5:1`), Binance público sin API keys, watchlist extensible con **ADA**    | `openspec/specs/crypto-regime/spec.md`    |
| **Dashboard Mobile-First + PIX**     | ✅ Listo | Shell `100dvh`, semáforos Macro/Cripto (ADA en top 3), comparador PIX (`ComparaPix`), simulador Carry Trade (`src/domain/math/**` **100%**)                                  | `openspec/specs/dashboard-ui/spec.md`     |
| **Build APK en GitHub Actions**      | ✅ Listo | Capacitor 8 endurecido (HTTPS, `allowBackup=false`, solo `INTERNET`), self-audit fail-closed en CI, artefacto `quant-pulse-debug.apk` (+ firma Release opcional por Secrets) | `openspec/specs/android-ci-build/spec.md` |

---

## Requisitos en tu PC

- **Node.js `>= 22.12`** (recomendado Node 24 LTS) y **npm**.
- **No necesitás Android Studio, JDK ni emulador** para desarrollar ni correr los tests.

---

## Instalación y uso en casa

```bash
git clone https://github.com/TadeoLeonFerenese/quant-pulse.git
cd quant-pulse
npm install
```

### 1. Levantar la app en desarrollo (PC + Celular por Wi-Fi)

```bash
npm run dev
```

Vite arranca con `--host` y te muestra dos URLs en la terminal:

- **En la PC:** abrí `http://localhost:5173` (usá DevTools `F12` → vista móvil).
- **En tu celular Android (mismo Wi-Fi):** abrí la URL `Network` (`http://<IP-de-tu-PC>:5173`) en Chrome del teléfono.

### 2. Correr todas las validaciones y tests

```bash
npm run test            # Suite completa (dominio, UI y contratos Android/CI)
npm run test:watch      # Modo interactivo mientras programás
npm run test:coverage   # Reporte de cobertura (exige 100% en src/domain/math/**)
npm run typecheck       # TypeScript estricto (tsc --noEmit)
npm run lint            # ESLint strictTypeChecked (--max-warnings 0)
npm run format:check    # Verifica formato Prettier
```

> **Regla del proyecto:** no ejecutar `npm run build` como validación local; validar siempre con `typecheck`, `test`, `test:coverage`, `lint` y `format:check`.

---

## Compilar y descargar la `.apk` en tu celular Android (GitHub Actions)

Quant-Pulse compila el paquete Android de forma 100% automatizada en la nube (`.github/workflows/android-apk.yml`) sin necesidad de instalar Android Studio, JDK ni emulador en tu PC.

### 1. Disparar una compilación (automática o manual en 1 toque)

- **Automática:** cada `push` a `main` dispara el workflow **`Android APK CI/CD`**.
  - Primero corre el job **`quality-gates`** (`typecheck`, `lint`, `format:check`, `test:coverage`). Si falla cualquier check, el pipeline se detiene (**fail-closed**) y **no** genera `.apk`.
  - Si todos los gates pasan, corre **`build-android-apk`**, endurece el proyecto Android con `scripts/android/hardenAndroidCli.ts` (HTTPS estricto, `network_security_config.xml` solo CAs del sistema, `allowBackup="false"`, únicamente permiso `android.permission.INTERNET`, `versionCode` monotónico por `GITHUB_RUN_NUMBER`) y compila la `.apk`.
- **Manual (desde el celular o PC):**
  1. Abrí el repositorio en GitHub → pestaña **Actions**.
  2. Seleccioná el workflow **Android APK CI/CD**.
  3. Tocá **Run workflow** → elegí la rama (`main`) → confirmá **Run workflow**.

### 2. Descargar e instalar `quant-pulse-debug.apk` en tu Android

1. Entrá a la ejecución verde más reciente en **Actions → Android APK CI/CD**.
2. Bajá hasta la sección **Artifacts** y descargá **`quant-pulse-debug-v0.1.0-r<N>`** (archivo `.zip`, disponible 30 días).
3. Descomprimí el `.zip` desde la app **Archivos** (Files) de Android y tocá **`quant-pulse-debug.apk`**.
4. La primera vez, Android te pedirá habilitar **Instalar apps desconocidas** para Chrome o Archivos; habilitalo una sola vez y tocá **Instalar**.
5. **Actualizaciones futuras:** cada build incrementa `versionCode` automáticamente, por lo que podés instalar una nueva `quant-pulse-debug.apk` encima de la anterior sin desinstalar (manteniendo la misma firma). Si en el futuro cambiás de `debug` a `release`, desinstalá la versión `debug` una sola vez antes de instalar la `release`.

### 3. (Opcional) Firma Release automática con GitHub Secrets (`quant-pulse-release.apk`)

El build `debug` funciona inmediatamente con **cero secretos**. Si querés generar además **`quant-pulse-release.apk`** firmada con tu propio keystore (sin guardar contraseñas ni archivos `.jks` en el repositorio), configurá estos **4 Repository Secrets** en **Settings → Secrets and variables → Actions → New repository secret**:

| Secret de GitHub            | Descripción                                                                         |
| --------------------------- | ----------------------------------------------------------------------------------- |
| `ANDROID_KEYSTORE_BASE64`   | Contenido de tu archivo `.jks` / `.keystore` codificado en Base64 en una sola línea |
| `ANDROID_KEYSTORE_PASSWORD` | Contraseña del keystore                                                             |
| `ANDROID_KEY_ALIAS`         | Alias de la clave dentro del keystore                                               |
| `ANDROID_KEY_PASSWORD`      | Contraseña de la clave (alias)                                                      |

Cómo generar el Base64 en una línea desde tu PC (sin commitear el `.jks` — `.gitignore` lo bloquea):

```bash
# PowerShell (Windows)
[Convert]::ToBase64String([IO.File]::ReadAllBytes("quant-pulse-release.jks")) | Set-Clipboard

# Linux / macOS
base64 -w 0 quant-pulse-release.jks
```

Cuando los 4 secrets estén presentes, el workflow decodifica temporalmente el keystore en `/tmp/quant-pulse-release.jks` (`chmod 600`), compila `./gradlew assembleRelease --no-daemon`, sube **`quant-pulse-release-v0.1.0-r<N>`** (`quant-pulse-release.apk`) y borra el archivo temporal siempre (`if: always()`). Si falta cualquiera de los 4 secrets, el paso Release se omite limpiamente sin romper el build Debug.

---

## Arquitectura del proyecto

Las dependencias apuntan estrictamente hacia adentro (`src/domain/` no importa React, Zustand, Zod ni IO):

```text
src/
├── domain/
│   ├── math/            # Matemática pura (100% cobertura obligatoria)
│   │   ├── outlierGuard.ts      # Guardia >4σ en <1s
│   │   ├── macroArbitrage.ts    # Dólar implícito, carry trade neto, Z-Score 30/90d (Welford + erf)
│   │   ├── cryptoRisk.ts        # Regímenes, funding/OI squeeze, VaR 95/99 y R:R > 2.5:1
│   │   └── pixArbitrage.ts      # Ranking de billeteras PIX y ahorro vs promedio
│   ├── integrity/       # Contratos fail-closed, frescura >10m y puertos
│   ├── macro/           # Tipos FX (MEP, CCL, BLUE, CRIPTO)
│   ├── crypto/          # Watchlist por defecto (BTC, ETH, ADA, SOL, BNB, XRP, LINK)
│   └── pix/             # Tipos de cotizaciones PIX (ARS / USDT)
├── infrastructure/
│   ├── http/            # safeFetch (HTTPS estricto, timeout 3s, Zod)
│   ├── cache/           # IndexedDbSnapshotCache + InMemorySnapshotCache
│   └── feeds/           # dolarApiClient.ts, binanceClient.ts y comparaPixClient.ts (sin API keys)
├── application/
│   ├── integrity/       # fetchWithIntegrity / runWithIntegrity (stale-while-revalidate)
│   ├── macro/           # evaluateMacroSignal (fail-closed)
│   ├── crypto/          # evaluateCryptoSignal (fail-closed)
│   ├── pix/             # evaluatePixSignal (fail-closed)
│   ├── dashboard/       # refreshMarketData (orquestador paralelo de feeds)
│   └── stores/          # Zustand atómicos (useIntegrityStore, useMacroStore, useCryptoStore, usePixStore)
└── ui/
    ├── atoms/           # Button, FormInput, FormSelect, IntegrityBadge, StatusPill
    ├── molecules/       # DashboardHeader, DashboardTabs, FailClosedBanner, ModalDialog, filas y chips
    ├── organisms/       # MacroTrafficLightCard, CryptoWatchlistSection, PixBestRateCard, CarryTradeSimulatorCard, WatchlistModal
    ├── containers/      # DashboardContainer (shell 100dvh, polling y frescura)
    └── hooks/           # useMediaQuery (paginación adaptativa 3 móvil / 10 desktop)

scripts/android/         # Endurecimiento determinista y auditoría fail-closed de Android
.github/workflows/       # android-apk.yml (quality gates + compilación APK en la nube)
```

---

## Flujo SDD y Especificaciones

Las especificaciones activas viven versionadas en `openspec/specs/` y el historial archivado en `openspec/changes/archive/`:

- `openspec/specs/dev-tooling/spec.md` — Scaffolding Vite 8 + React 19 + TS 6 + Vitest 5 + ESLint 10
- `openspec/specs/data-integrity/spec.md` — Guardia `>4σ`, `safeFetch` HTTPS + Zod, caché IndexedDB SWR
- `openspec/specs/macro-arbitrage/spec.md` — Brecha MEP/CCL/Blue/Cripto, carry trade neto, Z-Score 30/90d
- `openspec/specs/crypto-regime/spec.md` — Regímenes cripto, funding/OI squeeze, VaR 95/99 y `R:R > 2.5:1`
- `openspec/specs/dashboard-ui/spec.md` — Shell móvil `100dvh`, semáforos Macro/Cripto (con **ADA**), comparador PIX y simulador Carry Trade
- `openspec/specs/android-ci-build/spec.md` — Endurecimiento Capacitor 8 y pipeline CI/CD fail-closed para `.apk` Android
