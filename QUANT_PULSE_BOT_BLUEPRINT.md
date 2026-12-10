# QUANT-PULSE BOT — Blueprint de Arquitectura, Instalación y Prompt Maestro

Guía estructurada para crear el repositorio compañero **`quant-pulse-bot`**: un motor de ejecución automatizada, gestión de riesgo estricta y simulación (_Paper Trading_ / _Shadow Copy_) desacoplado de la aplicación cliente **Quant-Pulse**.

---

## 1. Visión y Regla de Oro de Arquitectura

**Quant-Pulse (APK / Web) NUNCA custodia llaves privadas ni guarda API Keys con permiso de trading.**

La arquitectura se divide estrictamente en dos sistemas independientes:

| Sistema                            | Rol                                       | Dónde corre                    | Qué guarda                                                                                                                   |
| ---------------------------------- | ----------------------------------------- | ------------------------------ | ---------------------------------------------------------------------------------------------------------------------------- |
| **`quant-pulse`** (este repo)      | **Tablero de control remoto y monitoreo** | Android (APK) / Navegador      | Preferencias locales, seguimiento manual y token autenticado contra **tu propio backend** (nunca credenciales del exchange). |
| **`quant-pulse-bot`** (repo nuevo) | **Cuarto de máquinas 24/7**               | VPS Linux / Docker con IP fija | API Keys cifradas (sin retiros), motor de órdenes, stop-loss duro, circuit breaker, kill switch y audit log en SQLite.       |

> **Principio Fail-Closed:** Si el celular se apaga, pierde señal o queda en segundo plano, el stop-loss y el límite de pérdida diaria siguen protegidos en el servidor 24/7.

---

## 2. Dónde Depositar el Capital y Cómo Blindarlo

### 2.1 Opciones reales por mercado

| Mercado                             | Dónde depositar capital `X`                                                                                                                          | Medidas de seguridad obligatorias                                                                                                                        | Tradeoffs                                                                                                                                                                    |
| ----------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Cripto CEX (Recomendado Fase 1)** | **Binance, Bybit u OKX** en una **subcuenta dedicada** únicamente al capital `X`.                                                                    | 1. Solo permiso **Spot Trading** (sin Futuros al inicio).<br>2. **Retiros (Withdrawals) DESACTIVADOS**.<br>3. **IP Whitelist** fijada a la IP de tu VPS. | Custodial, pero ofrece alta liquidez, comisiones bajas (~0.1%) y **Testnet gratis** (`https://testnet.binance.vision`) para probar meses sin arriesgar dinero real.          |
| **Cripto On-Chain / DEX (Fase 2+)** | **Hyperliquid** (_Agent / API Wallets_ que firman órdenes pero no pueden retirar) o wallet aislada en Solana/Arbitrum.                               | Llave operativa separada y saldo acotado al capital de prueba.                                                                                           | Mayor complejidad técnica (gas, slippage, nonces, custodia de llaves).                                                                                                       |
| **Acciones / CEDEARs**              | **Argentina (BYMA):** InvertirOnline (API oficial) o brokers con Matriz/pyRofex.<br>**USA:** **Alpaca** (API + Paper Trading) o Interactive Brokers. | Cuenta segregada y límites duros por orden y por rueda.                                                                                                  | En Argentina las comisiones (~0.5%–1% ida y vuelta) y horarios de mercado no sirven para alta frecuencia; solo conviene automatización lenta (DCA, rebalanceo, stop diario). |

### 2.2 Realidad técnica sobre Copy Trading por API

- **Qué SÍ existe por API:**
  - **Cripto On-Chain (100% público):** Ethereum, Solana, Arbitrum y Hyperliquid exponen todas las transacciones en tiempo real (vía **Helius**, **Alchemy**, **Moralis** o la API pública de **Hyperliquid**). Permite construir un módulo de **Shadow Copy** para medir rendimiento real antes de operar.
  - **Exchanges Cripto:** sus programas de _Copy Trading_ suelen restringir o demorar el acceso por API pública (priorizan su propia UI).
  - **Acciones (BYMA / Wall Street):** las operaciones de personas privadas **no son públicas** en tiempo real. Solo existen reportes **13F de la SEC** (grandes fondos de USA) con **45 días de retraso**.
- **Riesgos críticos a mitigar siempre:**
  1. **Hedging invisible:** una wallet compra en spot on-chain pero puede estar vendida en corto (short) en otro exchange.
  2. **Latencia y slippage:** entrar segundos después que una ballena empeora el precio de entrada y salida (y existen wallets _baiting_ que venden contra bots copiadores).
  3. **Protección desde la APK:** configurar tu propio **`% de pérdida` (Stop-Loss)** + **position sizing** (máx. 1–2% de riesgo por operación) + **límite de pérdida diaria** acota el daño pase lo que pase con el tercero copiado.

---

## 3. Stack Tecnológico Elegido

Entorno local verificado: **Node.js `v24.7.0`**, **npm `11.6.2`**, **Git `2.50.1`**, **Docker `29.7.2`**.

| Capa                         | Tecnología                                                                                                    | Justificación arquitectónica                                                                                                                                             |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Runtime & Lenguaje**       | **Node.js 24 LTS + TypeScript estricto** (`strict`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`) | Comparte lenguaje, estilo hexagonal y contratos **Zod** con `quant-pulse`. WebSockets nativos event-driven. _(Tradeoff: Python solo conviene si se prioriza ML pesado)._ |
| **API de Control Remoto**    | **Fastify v5 + `@fastify/cors` + `@fastify/helmet` + `@fastify/rate-limit` + Zod**                            | Servidor liviano, tipado y seguro para comunicar `quant-pulse` con el bot.                                                                                               |
| **Persistencia / Audit Log** | **SQLite local con `drizzle-orm` + `@libsql/client` + `drizzle-kit`**                                         | Persiste órdenes, idempotencia, posiciones, configuración de riesgo y _Shadow Copy_ en `data/bot.db` **sin requerir compilación C++ (`node-gyp`) en Windows**.           |
| **Adapter Exchange**         | **`fetch` nativo + `node:crypto` (HMAC-SHA256) + `ws` + Zod**                                                 | **Cero SDKs de terceros** tocando firmas financieras. Código propio pequeño, auditable y sin riesgo de supply-chain.                                                     |
| **Logging**                  | **Pino + `pino-pretty`** (con `redact` de secrets)                                                            | Enmascara automáticamente `apiKey`, `apiSecret`, `authorization` y tokens en cada log.                                                                                   |
| **Testing & Calidad**        | **Vitest + `@vitest/coverage-v8` + ESLint + Prettier**                                                        | Strict TDD con **100% de cobertura obligatoria en `src/domain/**`**.                                                                                                     |
| **Infraestructura**          | **Docker (multi-stage) + `docker-compose.yml`**                                                               | Deploy reproducible en VPS Linux 24/7 con IP fija para IP Whitelist.                                                                                                     |

---

## 4. Skills y MCPs Ya Instalados (Cómo Aprovecharlos)

Tu entorno global (`C:\Users\Tadeo Leon Ferense\.gemini\config\skills\`) ya cuenta con todas las skills necesarias — no hace falta instalar plugins externos:

| Etapa                              | Skill / MCP a usar                                                                                               | Para qué sirve en `quant-pulse-bot`                                                            |
| ---------------------------------- | ---------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| **Inicio del repo**                | `sdd-init` + `skill-registry`                                                                                    | Detecta stack, activa **Strict TDD** y registra estándares del proyecto en Engram.             |
| **Planificación y Specs**          | `/sdd-new <cambio>` (`sdd-explore` → `sdd-propose` → `sdd-spec` → `sdd-design` → `sdd-tasks`) + `spec-architect` | Define contratos Zod y escenarios Gherkin antes de codear reglas financieras.                  |
| **Implementación**                 | `sdd-apply` + `worker-engineer`                                                                                  | Ejecuta ciclos RED → GREEN → REFACTOR atómicos respetando Hexagonal Architecture.              |
| **Documentación al día**           | `context7` MCP                                                                                                   | Consulta docs actualizadas de Fastify v5, Drizzle ORM, Zod v4 y Node 24.                       |
| **Auditoría antes de dinero real** | `strict-judge` + **`judgment-day`**                                                                              | Doble revisión adversarial independiente sobre `src/domain/risk/` y el adapter de órdenes.     |
| **Memoria entre sesiones**         | `engram` MCP                                                                                                     | Persiste decisiones de arquitectura, gotchas de Binance (`LOT_SIZE`, `serverTime`) y progreso. |
| **Reglas propias (opcional)**      | `skill-creator`                                                                                                  | Permite crear `.agent/skills/trading-safety/SKILL.md` con invariantes propias del bot.         |

---

## 5. Proceso de Instalación Paso a Paso (Windows PowerShell)

### Paso 1 — Crear la carpeta del proyecto e instalar dependencias

Ejecutá estos comandos en **Windows PowerShell**:

```powershell
Set-Location "C:\Users\Tadeo Leon Ferense\Desktop\Repositorios"
New-Item -ItemType Directory -Path "quant-pulse-bot"
Set-Location "quant-pulse-bot"

git init
npm init -y

# Dependencias de producción
npm install fastify @fastify/cors @fastify/helmet @fastify/rate-limit zod dotenv drizzle-orm @libsql/client ws pino-pretty

# Dependencias de desarrollo (TypeScript estricto, Strict TDD, lint y migraciones)
npm install -D typescript tsx @types/node @types/ws vitest @vitest/coverage-v8 eslint @eslint/js typescript-eslint eslint-config-prettier prettier drizzle-kit
```

### Paso 2 — Obtener credenciales de prueba (Binance Spot Testnet, `$0` reales)

1. Ingresá a `https://testnet.binance.vision/` con tu cuenta de GitHub.
2. Generá un par **API Key + Secret Key** de **Testnet** (fondos ficticios para pruebas).
3. Creá `.env` a partir de `.env.example` cuando se genere en Fase 0 (nunca commitear `.env`).

### Paso 3 — Abrir el nuevo repo en Antigravity

1. Abrí la carpeta `C:\Users\Tadeo Leon Ferense\Desktop\Repositorios\quant-pulse-bot` como workspace en una conversación nueva.
2. Pegá el **Prompt Maestro** de la **Sección 7**.

---

## 6. Contrato de Integración con `quant-pulse` (Control Remoto)

Para conectar este repo (`quant-pulse`) con `quant-pulse-bot` en Fase 3:

- **Autenticación:** Header `Authorization: Bearer <API_BEARER_TOKEN>` (guardado en Android Keystore / EncryptedSharedPreferences o variable de entorno en web privada, nunca hardcodeado en el bundle).
- **Endpoints mínimos v1:**
  - `GET /v1/health` — Salud del proceso, latencia al exchange y modo (`TESTNET` / `LIVE`).
  - `GET /v1/bot/status` — Estado del circuit breaker (`RUNNING | PAUSED | HALTED_DAILY_LOSS | KILL_SWITCH`), capital asignado, drawdown diario y P&L.
  - `PUT /v1/bot/config` — Actualiza parámetros validados con Zod (`capitalUsd`, `maxRiskPerTradePct`, `stopLossPct`, `takeProfitPct`, `maxDailyLossPct`, símbolos permitidos).
  - `GET /v1/bot/positions` — Posiciones abiertas con precio actual, stop-loss activo y P&L no realizado.
  - `GET /v1/bot/orders` — Historial auditable de órdenes con `clientOrderId` idempotente.
  - `GET /v1/bot/shadow-report` — Métricas acumuladas del simulador _Shadow Copy_ (P&L bruto vs. neto tras slippage y comisiones).
  - `POST /v1/bot/kill-switch` — Parada de emergencia inmediata + registro en `audit_events`.

---

## 7. Prompt Maestro (Copiar y Pegar en `quant-pulse-bot`)

```markdown
Vamos a arrancar desde cero el proyecto `quant-pulse-bot`: un motor de ejecución automatizada, gestión de riesgo y simulación (Paper Trading / Shadow Copy) diseñado para trabajar en conjunto con mi aplicación cliente `quant-pulse` (que actúa únicamente como tablero de control remoto y monitoreo).

## 1. Primera acción obligatoria (antes de escribir código)

1. Ejecutá `sdd-init` y `skill-registry` para inicializar el contexto del proyecto `quant-pulse-bot` en Engram con **Strict TDD Mode** activado y 100% de cobertura obligatoria en `src/domain/**`.
2. Creá el archivo `AGENT.md` con las reglas de seguridad innegociables de este repo y la estructura base del proyecto (`tsconfig.json`, `vitest.config.ts`, `eslint.config.js`, `.prettierrc`, `.gitignore`, `.env.example`, `Dockerfile` y `docker-compose.yml`).
3. Usá Context7 si necesitás confirmar APIs actuales de Fastify v5, Drizzle ORM (`@libsql/client`) o Zod v4.
4. No ejecutes builds tras cambios salvo que yo lo pida; validá siempre con `npm run typecheck`, `npm run lint`, `npm run format:check` y `npx vitest run`.

## 2. Stack Tecnológico (ya instalado en package.json)

- **Runtime:** Node.js 24 LTS + TypeScript en modo estricto (`strict: true`, `noUncheckedIndexedAccess: true`, `exactOptionalPropertyTypes: true`, ESM).
- **API de Control Remoto:** Fastify + `@fastify/cors` + `@fastify/helmet` + `@fastify/rate-limit` + Zod.
- **Base de Datos / Audit Log:** SQLite local (`file:./data/bot.db`) vía `drizzle-orm` + `@libsql/client` + `drizzle-kit` (cero dependencias nativas de C++ en Windows).
- **Conexión Exchange:** Adaptador propio auditable con `fetch` nativo + `node:crypto` (HMAC-SHA256) + `ws` + validación Zod (PROHIBIDO usar SDKs externos de trading).
- **Logs:** Pino con `redact` obligatorio de `apiKey`, `apiSecret`, `authorization` y `token`.
- **Testing:** Vitest + `@vitest/coverage-v8` (umbral 100% lines/branches/functions/statements en `src/domain/**`).
- **Infraestructura:** `Dockerfile` multi-stage + `docker-compose.yml` para correr 24/7 en VPS con IP fija.

## 3. Reglas de Seguridad Innegociables (Security First — Fail-Closed)

1. **Default seguro:** `EXCHANGE_MODE` arranca SIEMPRE en `TESTNET` (`https://testnet.binance.vision`). Para habilitar `LIVE` debe exigir explícitamente variables de entorno de techo de riesgo (`MAX_CAPITAL_USD`, `MAX_POSITION_USD`, `MAX_DAILY_LOSS_PCT`, `API_BEARER_TOKEN`) y fallar al arrancar (fail-fast) si falta alguna.
2. **Solo Spot en Fase 1:** Cero apalancamiento / cero Futuros. Verificar explícitamente en documentación y checks que la API Key nunca tenga permisos de retiro (`withdraw`).
3. **Idempotencia estricta:** Toda orden enviada al exchange lleva un `clientOrderId` determinístico persistido en SQLite ANTES de llamar a la red, para impedir órdenes duplicadas ante reintentos o reinicios.
4. **Circuit Breaker & Kill Switch:**
   - Stop-loss duro por posición (configurable desde la API que consumirá `quant-pulse`).
   - Límite de pérdida diaria (`MAX_DAILY_LOSS_PCT`): si se alcanza, el bot cierra/pausa automáticamente y pasa a estado `HALTED_DAILY_LOSS` hasta reactivación manual.
   - Endpoint `POST /v1/bot/kill-switch` autenticado que detiene inmediatamente cualquier ejecución nueva y registra auditoría en SQLite.
5. **Integridad de datos (Fail-Closed):** Timeout estricto de 3s en llamadas HTTP, validación Zod de cada respuesta del exchange y rechazo de precios corruptos/anómalos (>4σ flash outlier) antes de tomar cualquier decisión.
6. **Cero secretos en repo o logs:** `.env` en `.gitignore`, `.env.example` documentado, y redacción en Pino.

## 4. Arquitectura Hexagonal (Ports & Adapters)

Organizá `src/` estrictamente así:

- `src/domain/` (100% puro, cero imports de red/DB/env, 100% test coverage):
  - `risk/`: `positionSizing.ts` (tamaño máximo por trade según capital asignado y % de riesgo), `stopLossGuard.ts` (evaluación de stop-loss, take-profit, trailing stop y drawdown diario), `circuitBreaker.ts` (estados `RUNNING | PAUSED | HALTED_DAILY_LOSS | KILL_SWITCH`).
  - `orders/`: tipos de órdenes, máquina de estados (`PENDING -> SUBMITTED -> FILLED | REJECTED | CANCELED`) y generador determinístico de `clientOrderId`.
  - `copy/`: `shadowCopyEngine.ts` (simulador de copiado de señales externas con cálculo explícito de latencia, slippage y comisiones antes de aprobar estrategias).
  - `ports/`: interfaces `ExchangePort`, `SignalFeedPort`, `BotRepositoryPort`, `AlertNotifierPort`.
- `src/application/`: casos de uso (`executeGuardedOrder`, `evaluateOpenPositions`, `processShadowSignal`, `triggerKillSwitch`, `updateRiskConfig`).
- `src/infrastructure/`:
  - `config/env.ts` (Zod fail-fast).
  - `db/` (schema Drizzle + migraciones + repositorio SQLite para `risk_config`, `orders`, `positions`, `shadow_trades`, `audit_events`).
  - `exchanges/binanceSpotTestnetAdapter.ts` (firma HMAC-SHA256, sync de reloj `serverTime`, manejo de `LOT_SIZE`/`PRICE_FILTER`, testnet por defecto).
  - `http/` (servidor Fastify autenticado con Bearer Token, endpoints `/v1/health`, `/v1/bot/status`, `/v1/bot/config`, `/v1/bot/positions`, `/v1/bot/orders`, `/v1/bot/shadow-report`, `/v1/bot/kill-switch`).
  - `alerts/telegramNotifier.ts` (opcional vía env para avisos de ejecución, stop-loss o kill switch).

## 5. Plan de trabajo por fases (Interactive SDD)

Trabajemos en modo **Interactive** (frená entre fases para que revise):

- **Fase 0 (Bootstrap):** Configuración del repo, `AGENT.md`, Drizzle/SQLite, `env.ts` y tests base pasando.
- **Fase 1 (Núcleo de Riesgo — `/sdd-new risk-engine-core`):** Motor matemático puro (`positionSizing`, `stopLossGuard`, `circuitBreaker`, `orderStateMachine`) con 100% cobertura bajo Strict TDD.
- **Fase 2 (Adaptador Binance Spot Testnet — `/sdd-new binance-testnet-adapter`):** Firma HMAC, filtros de precisión, idempotencia en SQLite y ejecución segura en Paper Trading.
- **Fase 3 (API de Control Remoto para Quant-Pulse — `/sdd-new control-api`):** Endpoints Fastify autenticados + contrato Zod listo para consumir desde `quant-pulse` (leer estado/P&L, setear `% de pérdida` y activar Kill Switch).
- **Fase 4 (Shadow Copy Simulator — `/sdd-new shadow-copy-tracker`):** Puerto `SignalFeedPort` para escuchar wallets públicas on-chain (ej. Hyperliquid / Solana / EVM) y registrar durante 30–60 días el P&L simulado descontando slippage y fees reales SIN tocar fondos reales.

Antes de crear archivos, confirmame que `sdd-init` quedó listo y proponé el plan de Fase 0 para que te dé el OK.
```

---

## 8. Checklist Obligatorio Antes de Pasar de Testnet a Dinero Real

- [ ] **100% cobertura** en `src/domain/**` (position sizing, stop-loss, circuit breaker, idempotencia).
- [ ] Auditoría adversarial **`judgment-day`** aprobada sobre `src/domain/risk/` y el adapter de Binance.
- [ ] Mínimo **30 días en Testnet / Shadow Copy** sin crashes, sin órdenes duplicadas y con P&L neto positivo tras comisiones y slippage reales.
- [ ] Subcuenta dedicada creada con capital mínimo aislado que estés dispuesto a perder.
- [ ] API Key con **Retiros DESACTIVADOS**, **Solo Spot** e **IP Whitelist** fijada a tu VPS.
- [ ] **Kill Switch** probado en vivo y alertas funcionando en tu celular (Telegram/push).
