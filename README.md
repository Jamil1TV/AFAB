<div align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="project/frontend/public/assets/afab-logo-dark.png" />
    <source media="(prefers-color-scheme: light)" srcset="project/frontend/public/assets/afab-logo-light.png" />
    <img src="project/frontend/public/assets/afab-logo-dark.png" alt="AFAB Logo" width="220" />
  </picture>

  <h1>AFAB — AI Finance Assistant for Business</h1>

  <p>
    <strong>Multi-Tenant Business Financial Management, Deterministic Forecasting &amp; Self-Hosted Financial Intelligence Platform</strong>
  </p>
  <p>
    <em>Next.js 16 Web App &bull; Native Flutter Mobile App &bull; Java 21 / Spring Boot 4.1 REST API &bull; PostgreSQL 16 + pgvector &bull; Self-Hosted Ollama AI</em>
  </p>
</div>

---

AFAB (**AI Finance Assistant for Business**) is a full-stack, multi-tenant financial management and decision-intelligence platform engineered for Small and Medium-Sized Businesses (SMEs), founders, agencies, and multi-entity operators across English and Arabic (RTL) markets. It brings together real-time cash-basis bookkeeping, multi-currency ledger tracking with immutable FX snapshots, customer invoicing, budget and recurring-obligation controls, private receipt storage, visual node-based financial scenario simulation (**Decision Flow Studio**), and privacy-first self-hosted AI assistance — all backed by an authoritative Java 21 / Spring Boot 4.1 modular monolith.

- **Main Purpose:** Help business owners organize cash inflows and outflows, monitor business health across workspaces, and test financial decisions quantitatively before committing capital.
- **Target Users:** SME owners, independent studios, growing agencies, and multi-workspace business operators seeking operational financial clarity in both English and Arabic RTL.
- **Core Value Proposition:** Strict server-side `BigDecimal` financial precision and tenant isolation combined with interactive visual DAG cash-flow modeling (1,000-path Monte Carlo & Goal-Seek optimization) and private self-hosted AI via Ollama — without exposing financial ledgers to third-party LLM APIs.

---

## Project Overview

Small and medium-sized businesses often outgrow spreadsheets long before they need heavyweight statutory ERP software, yet fragmented tools leave cash flow, customer invoices, multi-currency conversions, receipts, and forward-looking planning disconnected. AFAB solves this operational gap by providing a unified workspace for day-to-day financial visibility and quantitative decision support.

> **Product Scope Boundary:** AFAB is a business financial-management and decision-intelligence platform. It is not a statutory accounting system, payroll processor, or tax-filing ERP.

### How the Platform Works Together

1. **Spring Boot Backend (`project/backend/`):** Acts as the single source of truth for authentication, RBAC and tenant isolation (`X-Business-Id`), cash-basis financial calculations (`BigDecimal`), Flyway-managed PostgreSQL persistence, Redis distributed rate limiting, private MinIO receipt storage, Stripe subscription lifecycle handling, deterministic simulation engines, and local Ollama AI orchestration.
2. **Web Application (`project/frontend/`):** A responsive Next.js 16 App Router interface delivering full desktop dashboards, bilingual English/Arabic RTL views, dynamic theme customization, multi-sheet Excel/PDF exports, and the interactive `@xyflow/react` + `elkjs` Decision Flow Studio canvas. Same-origin `/api/v1/*` rewrites proxy cleanly to the Spring Boot backend.
3. **Native Mobile Application (`project/mobile/`):** A native Flutter application built with Riverpod and GoRouter that connects directly to the same `/api/v1` REST API using `Dio`, persistent cookie storage, and secure token handling. It adapts seamlessly across phones (bottom navigation bar) and tablets (navigation rail) with full English and Arabic RTL parity.

---

## Key Features

The inventory below reflects features verified directly in the source code and database migrations (`V1`–`V34`), distinguishing implemented capabilities from partial or planned items.

### Authentication & Account Security
- Email/password registration and login with **BCrypt (work factor 12)** hashing.
- **Google Sign-In** authentication endpoint (`/api/v1/auth/google`, `V34`).
- Email OTP verification, resend verification, and both OTP and tokenized link password-reset flows.
- **Two-Factor Authentication (TOTP 2FA)** with backup codes, failed-login lockout thresholds, and active session inspection/revocation (`/api/v1/user/me/sessions`).
- Short-lived in-memory access tokens paired with `HttpOnly` refresh cookies, SHA-256 token hashing, refresh token rotation, token-family reuse revocation, and double-submit CSRF protection.

### Multi-Tenant Business Management
- Many-to-many workspace membership model (`business_members`) with `OWNER`, `ADMIN`, and `MEMBER` roles.
- Multi-business creation, archival, and live workspace switching enforced server-side via the `X-Business-Id` header and `CurrentBusinessService`.
- Tier-enforced workspace quotas (`Free`: 1, `Plus`: 3, `Pro`: 5) and formal ownership transfer (`POST /api/v1/business/{id}/transfer-ownership`).

### Financial Dashboard
- Live cash-basis KPI summaries (Revenue, Expenses, Net Income, Profit Margin) with period-over-period variance deltas (`weekly`, `monthly`, `yearly`).
- Trailing revenue/expense charts, expense category breakdowns, budget utilization status, deterministic overdue/budget reminders, top customer rankings, and a natural-language **Quick-Add** bar.

### Transactions, Income & Expenses
- Full multi-currency transaction CRUD (`/api/v1/transactions`) with immutable **FX snapshots** (`original_amount`, `original_currency`, `base_currency`, `exchange_rate`, `converted_amount`, `fx_rate_source`, `fx_rate_timestamp`) so base-currency changes never retroactively mutate historical ledger entries.
- Multi-category **split transactions** with balance validation, `taxDeductible` and `taxRate` tracking, soft deletion (`deleted_at`), global + business-custom category management (`/api/v1/categories`), and dedicated period-aware **Revenue** (`/api/v1/revenue`) and **Expenses** (`/api/v1/expenses`) analytics views.

### Invoice Management & Customer Management
- Full cash-basis invoice lifecycle (`DRAFT` → `UNPAID` / `ISSUED` → `PARTIALLY_PAID` → `PAID` / `OVERDUE` / `CANCELLED`) with atomic per-business sequential numbering (`invoice_sequences`).
- Idempotent payment recording (`POST /api/v1/invoices/{id}/payments` with `Idempotency-Key` deduplication) creating 1:1 linked Income Transactions with FX snapshots; unpaid invoices never inflate cash-basis revenue.
- Wet-signature stamping and branded PDF invoice export.
- Multi-tenant **Customer CRM** (`/api/v1/customers`) with unique customer codes, search/filter controls, soft archive, and live invoice/payment financial aggregates (with additional order-history tracking in the Web directory).

### Budget Management & Recurring Transactions
- **Business Budgets (`/api/v1/budgets`):** Overall and expense-category budgets (`MONTHLY`, `QUARTERLY`, `YEARLY`, `CUSTOM`), split-safe real-time spending calculations, and deterministic `OK` / `APPROACHING` / `OVER_BUDGET` threshold alerts.
- **Recurring Transactions (`/api/v1/recurring-transactions`):** Timezone-aware idempotent recurring engine (`WEEKLY`, `MONTHLY`, `QUARTERLY`, `YEARLY`) protected by pessimistic locking and unique `(recurring_transaction_id, scheduled_date)` constraints, plus pause/resume and manual trigger controls.
- *Platform coverage note:* Both modules have complete Spring Boot REST APIs and dedicated native Flutter Mobile screens (`/budgets`, `/recurring`). On Web, budget utilization and recurring commitments are integrated into the Dashboard, Financial Calendar, Pulse, AI Copilot, and Decision Flow Studio rather than standalone `/dashboard/budgets` or `/dashboard/recurring` pages.

### Financial Calendar & Currency Intelligence
- **Financial Calendar:** Monthly calendar grid and daily cash-flow timeline surfacing historical transactions, due/overdue invoices, and scheduled recurring items on both Web and Mobile.
- **Currency Management & Exchange Rates (`/api/v1/currencies`):** 166-currency FX rate engine, live converter, historical trend visualization, FX exposure/risk simulator, configurable rate alerts, and non-destructive base-currency migration.

### Financial Reports & Data Export
- Live **Profit & Loss (P&L)** statement, **Cash Flow** statement, and **Two-Period Comparative Analysis** (`/api/v1/reports`) with monthly export quota tracking.
- **Data Export Engine:** RFC 4180 UTF-8 BOM CSV exports (Arabic/English Excel compatible), multi-sheet `.xlsx` Excel workbooks (`xlsx` on Web / `excel_community` on Mobile), and branded `.pdf` statements (`OpenPDF` on Backend, `jsPDF` on Web, `pdf` on Mobile).

### Self-Hosted AI Copilot & Business Memory
- **AI Copilot (`/api/v1/ai/conversations/**`):** Streaming Server-Sent Events (SSE) assistant powered strictly by self-hosted **Ollama** (`gemma4:e4b` chat model + `embeddinggemma-2:270m` 768-dim embeddings in PostgreSQL `pgvector`), combining vector + lexical hybrid retrieval, file attachment staging, read-only financial tool calling, and human-in-the-loop approval gates before any write action is executed.
- **Business Memory (`/api/v1/ai/memories/**`):** Tenant-scoped semantic memory store allowing users to inspect, pin, create, edit, and delete persistent business context used by the Copilot.

### Decision Lab & Visual Flow Studio
- **Quick Builder (`/api/v1/ai/scenarios/**`):** 7-preset deterministic what-if cash-flow simulator with 1,000-path seeded Monte Carlo risk bands, sensitivity drivers, and plan-vs-actual variance.
- **AFAB Decision Flow Studio (`/api/v1/ai/studios/**`):** Shared canonical `schemaVersion: 1` visual DAG financial modeling engine across Backend, Web (`@xyflow/react` + `elkjs`), and Flutter Mobile (`InteractiveViewer` Canvas + accessible Outline mode):
  - **36 registered node types** across 7 categories and **17 typed ports** with safe widening rules.
  - AST-safe `BigDecimal` expression parser (`SafeFormulaEvaluator`), optimistic `draftVersion` concurrency locking (`409 Conflict`), and immutable version history/restore.
  - Industry and stress-test templates, 2–4 variant **Compare Arena**, deterministic binary-search **Goal-Seek Solver** (`POST /api/v1/ai/studios/{studioId}/goal-seek`), Gemma 4 structural auto-wiring proposals with ghost previews, expiring read-only share links, and CSV/XLSX/OpenPDF/PNG exports.

### Financial Health Intelligence & Notifications
- **AFAB Pulse v2 & Financial Health Guardian (`/api/v1/ai/pulse/**`, `/api/v1/ai/health-guardian`):** Deterministic financial anomaly/risk rules, weekly executive briefing, dismiss/snooze feedback loop, and 6-dimension health scoring with explicit `NO_DATA` / coverage distinction.
- **Notifications (`/api/v1/notifications`):** Bilingual (`en` / `ar`) notification feed supporting mark-as-read, mark-all-read, dismiss, and clear-read operations.

### Subscription, Entitlements & Stripe Billing
- Server-enforced subscription engine (`Free`, `Plus`, `Pro`) with one-time 7-day trials, atomic SQL `usage_counters`, and structured `403 PLAN_LIMIT_REACHED` responses.
- **Stripe Billing (`/api/v1/billing/**`):** Checkout session creation and verification, Customer Portal links, signature-verified webhook ingestion (`/api/v1/billing/webhook`), cancel/resume/upgrade/downgrade lifecycle controls, and billing history.

### User Settings & Private Receipt Storage
- **Settings:** General profile, Business Profile, Security (password, TOTP 2FA, sessions), **Appearance Customizer** (8 fintech accent presets, custom hex picker, 6 font archetypes, density, OLED pure-black mode on Mobile), **Wet Signature Studio** (draw or upload transparent ink signatures), bilingual English/Arabic RTL switcher, Data Export center, and **Safe Account Deletion** preflight (`GET /api/v1/user/me/deletion-preflight`) with sole-owner protection and anonymized tombstones.
- **Private Receipt Storage (`/api/v1/receipts`):** Private MinIO/S3 bucket storage with MIME + magic-byte validation, file-size limits (10 MB default), SHA-256 checksums, tenant-prefixed object keys, authenticated binary streaming, and short-lived presigned URLs.

---

## Applications

### Web Application (`project/frontend/`)
Built with **Next.js 16.4.6 (App Router)**, **React 19.2.4**, **TypeScript 5**, and **Tailwind CSS v4**. Serves the public landing page, localized `/en` and `/ar` (RTL) routes via `next-intl`, interactive dashboards with Recharts, multi-sheet Excel/PDF exports, Appearance Customizer, Wet Signature canvas, and the `@xyflow/react` + `elkjs` visual Decision Flow Studio. Same-origin Next.js rewrites forward `/api/v1/:path*` to the Spring Boot backend, simplifying cookies and avoiding CORS preflight overhead.

### Mobile Application (`project/mobile/`)
Built with **Flutter (`sdk: ^3.12.2`, verified on Flutter 3.50.1)**, **Riverpod 3.5**, **GoRouter 18.1**, and **Dio 5.9**. Uses an adaptive navigation shell (`AdaptiveShell`) providing a 5-tab bottom navigation bar on phones and a persistent navigation rail on tablets, full English/Arabic RTL localization (`l10n`), OLED dark/light theming, biometric lock support (`local_auth`), offline/maintenance resilience, native Budgets and Recurring screens, and a touch-friendly Decision Flow Studio (`InteractiveViewer` canvas + structured Outline mode). Configured with Android, iOS, Web, Windows, Linux, and macOS Flutter targets (primary CI compilation target: Android debug APK).

### Backend Application (`project/backend/`)
Built with **Java 21 LTS** and **Spring Boot 4.1.0** following a package-by-feature modular monolith architecture (`auth`, `business`, `dashboard`, `finance`, `customers`, `invoices`, `recurring`, `receipts`, `budgets`, `reports`, `notification`, `subscription`, `ai`, `user`, `security`, `mail`, `config`). Exposes versioned `/api/v1/**` REST endpoints documented via Springdoc OpenAPI (`/swagger-ui.html`, `/api-docs`) and canonical contract specs under `project/contracts/`.

---

## Technology Stack

| Layer | Verified Technologies |
| --- | --- |
| **Web Frontend** | Next.js `16.4.6` (App Router, `proxy.ts`), React `19.2.4`, TypeScript `5`, Tailwind CSS `v4`, `@base-ui/react`, `shadcn`, `next-intl` `4.13.2` (EN/AR RTL), `next-themes`, Recharts `3.8.0`, `@xyflow/react` `13.0.3`, `elkjs` `0.12.2`, Framer Motion `12.42.2`, Lucide React, `jspdf` `4.2.1`, `xlsx` `0.18.5`, `sonner` |
| **Mobile App** | Flutter `3.50.1` / Dart `^3.12.2`, `flutter_riverpod` `3.5.0`, `go_router` `18.1.3`, `dio` `5.9.2`, `dio_cookie_manager` `3.4.0`, `flutter_secure_storage` `10.2.0`, `shared_preferences` `2.5.4`, `decimal` `3.2.6`, `fl_chart` `1.3.1`, `lucide_icons_flutter`, `google_fonts`, `flutter_dotenv` `6.0.2`, `pdf` `3.13.1`, `excel_community` `2.6.2`, `local_auth` `3.0.2`, `speech_to_text` `7.4.0` |
| **Backend API** | Java `21` LTS, Spring Boot `4.1.0`, Spring Web, Spring Security, Spring Data JPA / Hibernate (`ddl-auto: none`), Jakarta Bean Validation, Spring Mail, Spring Data Redis, JJWT `0.12.6`, Bucket4j `8.10.1`, MinIO Java SDK `9.0.3`, OpenPDF `2.0.3`, Stripe Java SDK `34.2.0`, Springdoc OpenAPI `3.0.2`, Maven `3.9` |
| **Database** | PostgreSQL `16` (`pgvector/pgvector:pg16`), `pgvector` 768-dim vector search, Flyway forward-only migrations (`V1`–`V34`) |
| **Infrastructure** | Docker & Docker Compose (`project/docker-compose.yml`), Redis `7` (`redis:7-alpine`), MinIO S3-compatible object storage (`elestio/minio:latest` in local Compose; digest-pinned `cgr.dev/chainguard/minio` in CI) |
| **AI Integrations** | Self-hosted **Ollama** (`gemma4:e4b` chat/synthesis/studio drafting, `embeddinggemma-2:270m` embeddings); deterministic Java `BigDecimal` Monte Carlo & Goal-Seek engines |
| **Testing & CI/CD** | JUnit 5 & Spring Security Test, ESLint `9` (`eslint-config-next`), TypeScript `tsc`, `flutter_test` & `mocktail`, GitHub Actions (`.github/workflows/ci.yml`) |

---

## System Architecture

AFAB enforces strict separation between client presentation and authoritative backend state. Every authenticated request carries a bearer JWT access token (plus `X-Business-Id` for tenant scoping and `X-CSRF-Token` for cookie-authenticated mutations), validated through `JwtAuthenticationFilter` and `CurrentBusinessService` before reaching any domain service.

```mermaid
flowchart TB
    subgraph Clients["Client Applications"]
        Web["Web Client (Next.js 16 App Router, EN/AR RTL)"]
        Mobile["Flutter Mobile Client (Android / iOS / Tablet, Dio + CookieJar)"]
    end

    subgraph Proxy["Same-Origin Web Rewrite"]
        NextProxy["Next.js Rewrite Proxy (/api/v1 -> 127.0.0.1:8080)"]
    end

    subgraph Backend["Spring Boot 4.1 Modular Monolith (/api/v1)"]
        Sec["Spring Security + JWT Filter + CSRF/Origin + Redis Lua Rate Limiter"]
        Tenant["CurrentBusinessService (X-Business-Id Tenant Isolation & Plan Entitlements)"]
        Domains["Domain Services (Auth, Ledgers, Invoices, Customers, Budgets, Recurring, Reports, FX)"]
        Sim["Deterministic Engines (BigDecimal Cashflow, 1000-Path Monte Carlo, Goal-Seek, Pulse Rules)"]
        AiOrch["Self-Hosted AI Orchestrator (SSE Copilot, Hybrid pgvector RAG, Tool Gate)"]
    end

    subgraph DataInfra["Data, Storage & External Services"]
        PG["PostgreSQL 16 + pgvector (Flyway V1-V34)"]
        Redis["Redis 7 (Distributed Rate Limits & Cache)"]
        MinIO["MinIO S3 Storage (Private Receipt Bucket)"]
        Ollama["Self-Hosted Ollama (gemma4:e4b + embeddinggemma-2:270m)"]
        Stripe["Stripe API (Checkout, Portal, Signed Webhooks)"]
        SMTP["SMTP Mail Server (OTP, Verification, Password Reset)"]
    end

    Web --> NextProxy
    NextProxy --> Sec
    Mobile --> Sec
    Sec --> Tenant
    Tenant --> Domains
    Tenant --> Sim
    Tenant --> AiOrch

    Domains --> PG
    Domains --> Redis
    Domains --> MinIO
    Domains --> Stripe
    Domains --> SMTP
    Sec --> Redis
    Sim --> PG
    AiOrch --> PG
    AiOrch --> Ollama
```

---

## Repository Structure

```text
AFAB/
├── .github/
│   └── workflows/
│       └── ci.yml                 # 4-job GitHub Actions CI pipeline (Frontend, Backend, Mobile, Docker)
├── README.md                      # Root GitHub repository documentation (this file)
├── screenshots/                   # Optional standalone collection of raw Web & Mobile UI PNGs (unreferenced by README)
└── project/
    ├── README.md                  # P0/P1 foundation summary and local setup notes
    ├── docker-compose.yml         # Local PostgreSQL (pgvector), Redis, MinIO & Spring Boot backend stack
    ├── .env.example               # Backend & Docker Compose environment template
    ├── P0_P1_TESTING_GUIDE.md     # End-to-end manual & automated verification guide
    ├── Context/                   # Shared AI/engineering context packs (Backend, Frontend, Shared)
    ├── contracts/                 # OpenAPI 3 specs (identity, finance, reports, subscription, ai-decision-studio)
    ├── design-system/afab/        # Design system specifications and per-page UI tokens
    ├── backend/                   # Java 21 / Spring Boot 4.1 modular monolith (pom.xml, src/, Flyway V1-V34)
    ├── frontend/                  # Next.js 16 App Router Web app (app/[locale]/, components/, lib/, messages/)
    └── mobile/                    # Native Flutter Mobile app (lib/, android/, ios/, test/, integration_test/)
```

---

## Getting Started

### 1. Prerequisites

- **Docker Desktop / Docker Engine** with Docker Compose v2 (`docker compose version`)
- **Java 21 LTS** & **Apache Maven 3.9+** (optional if running the backend via Docker Compose)
- **Node.js 22 LTS** & **npm 10+** (for `project/frontend`)
- **Flutter SDK 3.50.x** (Dart `^3.12.2`) & **Android SDK / Emulator** (for `project/mobile`)
- **Ollama** *(optional, for live AI Copilot & narrative synthesis)* with `gemma4:e4b` and `embeddinggemma-2:270m` pulled locally

### 2. Environment Configuration

Create untracked local `.env` files from the provided templates and replace every `CHANGE_ME_...` placeholder with locally generated values. **Never commit `.env` files or real credentials.**

```bash
# Backend & Docker Compose environment
cp project/.env.example project/.env

# Flutter Mobile environment
cp project/mobile/.env.example project/mobile/.env
```

Generate a strong Base64 `JWT_SECRET` (minimum 256 bits):

```bash
openssl rand -base64 64
```

### 3. Start Core Infrastructure (Docker Compose)

```bash
cd project
docker compose up -d postgres redis minio
docker compose ps
```

Services exposed locally:
- **PostgreSQL 16 + pgvector:** `localhost:5432`
- **Redis 7:** `localhost:6379`
- **MinIO S3 API & Console:** `http://localhost:9000` (API) / `http://localhost:9001` (Web Console)

### 4. Start the Spring Boot Backend

**Option A — Run via Docker Compose (recommended for consistent JDK 21 / Maven 3.9):**

```bash
cd project
docker compose up -d afab-backend
docker compose logs -f afab-backend
```

**Option B — Run directly on host with Maven:**

```bash
cd project/backend
mvn spring-boot:run -Dspring-boot.run.profiles=local
```

Verify backend health and Swagger UI:
- Health probe: `http://localhost:8080/api/v1/health`
- OpenAPI Swagger UI: `http://localhost:8080/swagger-ui.html`

### 5. Install & Start the Web Frontend

```bash
cd project/frontend
npm install
npm run dev
```

Open `http://localhost:3000/en` (English) or `http://localhost:3000/ar` (Arabic RTL).

> **Lockfile Note:** If `npm ci` reports an `@emnapi` optional-dependency lockfile mismatch on Linux/macOS due to cross-platform lockfile drift, run `npm install --package-lock-only --ignore-scripts --no-audit --no-fund && npm ci` or use `npm install` during local development.

### 6. Install & Start the Flutter Mobile App

```bash
cd project/mobile
flutter pub get
flutter run
```

### 7. Android Emulator API Networking

Android emulators map the host machine's loopback interface (`127.0.0.1`) to `10.0.2.2`. Ensure `project/mobile/.env` (or `--dart-define`) uses the correct target URL:

| Target Environment | `API_BASE_URL` |
| --- | --- |
| **Android Emulator** | `http://10.0.2.2:8080/api/v1` |
| **iOS Simulator / Desktop / Localhost** | `http://127.0.0.1:8080/api/v1` |
| **Physical Device (LAN)** | `http://<HOST_LAN_IP>:8080/api/v1` |

You can also override without editing `.env`:

```bash
cd project/mobile
flutter run --dart-define=API_BASE_URL=http://10.0.2.2:8080/api/v1 --dart-define=ENVIRONMENT=local
```

### 8. Common Docker Compose Commands

```bash
cd project
docker compose config --quiet            # Validate Compose configuration
docker compose up -d                     # Start infrastructure + backend
docker compose logs -f afab-backend      # Stream backend logs
docker compose down                      # Stop and remove containers (preserve volumes)
docker compose down -v                   # Stop and remove containers + persistent volumes
```

---

## Environment Configuration

All variables below use safe placeholder values. Create local untracked `.env` files from `project/.env.example` and `project/mobile/.env.example`.

### Backend & Docker Compose (`project/.env`)

| Variable | Example Placeholder | Purpose |
| --- | --- | --- |
| `POSTGRES_HOST`, `POSTGRES_PORT`, `POSTGRES_DB`, `POSTGRES_USER`, `POSTGRES_PASSWORD` | `localhost`, `5432`, `afab`, `afab_user`, `CHANGE_ME_STRONG_DB_PASSWORD` | PostgreSQL 16 + pgvector connection |
| `SPRING_PROFILES_ACTIVE`, `SERVER_PORT` | `local`, `8080` | Active Spring profile and HTTP port |
| `FRONTEND_URL`, `CORS_ALLOWED_ORIGINS` | `http://localhost:3000`, `http://localhost:3000,http://localhost:3001` | Password reset/email links & allowed browser origins |
| `JWT_SECRET` | `CHANGE_ME_BASE64_ENCODED_256_BIT_OR_LONGER_SECRET` | HS256/HS512 JWT signing secret (validated at startup) |
| `AFAB_COOKIE_SECURE`, `AFAB_COOKIE_SAME_SITE`, `AFAB_ALLOW_DEV_OTP` | `false` (local) / `true` (prod), `Lax`, `false` | Refresh cookie flags and local-only dev OTP guard |
| `REDIS_HOST`, `REDIS_PORT`, `REDIS_PASSWORD`, `AFAB_RATE_LIMIT_FAIL_MODE` | `localhost`, `6379`, `""`, `fail_closed` | Redis connection & rate-limiter outage policy |
| `MINIO_ENDPOINT`, `MINIO_PUBLIC_ENDPOINT`, `MINIO_ACCESS_KEY`, `MINIO_SECRET_KEY`, `MINIO_BUCKET` | `http://localhost:9000`, `http://localhost:9000`, `CHANGE_ME_MINIO_ACCESS_KEY`, `CHANGE_ME_MINIO_SECRET_KEY`, `afab-receipts` | Private S3/MinIO receipt storage |
| `MAIL_HOST`, `MAIL_PORT`, `MAIL_USERNAME`, `MAIL_PASSWORD`, `MAIL_FROM` | `smtp.example.com`, `587`, `CHANGE_ME_SMTP_USERNAME`, `CHANGE_ME_SMTP_APP_PASSWORD`, `no-reply@example.com` | Transactional SMTP verification & reset emails |
| `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `STRIPE_PORTAL_CONFIGURATION_ID` | `""` (optional local), `""`, `bpc_...` | Stripe Checkout, Portal, and webhook verification |
| `OLLAMA_BASE_URL`, `AFAB_AI_ENABLED`, `AFAB_AI_CHAT_MODEL`, `AFAB_AI_EMBED_MODEL` | `http://host.docker.internal:11434`, `true`, `gemma4:e4b`, `embeddinggemma-2:270m` | Self-hosted Ollama AI inference & embeddings |

### Web Frontend (`project/frontend/`)

| Variable | Example Placeholder | Purpose |
| --- | --- | --- |
| `NEXT_PUBLIC_API_URL` | `http://localhost:8080/api/v1` *(optional)* | Overrides API base URL; when unset in browser, uses same-origin `/api/v1` via Next.js rewrites |

### Flutter Mobile (`project/mobile/.env`)

| Variable | Example Placeholder | Purpose |
| --- | --- | --- |
| `API_BASE_URL` | `http://10.0.2.2:8080/api/v1` | Backend `/api/v1` endpoint (bundled via `flutter_dotenv` asset `.env`) |
| `WEB_APP_URL` | `http://localhost:3000` | Companion web app deep-link / billing return base URL |
| `ENVIRONMENT` | `local` | Runtime environment identifier (`local`, `staging`, `prod`) |

---

## Testing

### Backend (Unit & Integration)

```bash
# Fast unit tests (no external services required)
cd project/backend
mvn -B test

# Full unit + end-to-end integration tests (requires PostgreSQL + pgvector, Redis, and MinIO)
cd project/backend
RUN_INTEGRATION_TESTS=true mvn -B clean test
```

### Web Frontend

```bash
cd project/frontend
npx tsc --noEmit                                          # TypeScript type check
npm run lint                                              # ESLint check
NEXT_PUBLIC_API_URL=http://localhost:8080/api/v1 npm run build  # Production build
```

### Flutter Mobile

```bash
cd project/mobile
dart format --output=none --set-exit-if-changed lib test integration_test
flutter analyze
flutter test
flutter build apk --debug
```

### Docker Compose Configuration

```bash
cd project
docker compose --env-file .env.example config --quiet
```

---

## CI/CD

GitHub Actions automation is configured in [`.github/workflows/ci.yml`](.github/workflows/ci.yml) using least-privilege token permissions (`contents: read`), triggering on pushes to `master`, `main`, and `feat/**` and on pull requests targeting `master` and `main`. The pipeline defines four independent jobs:

| Job | Working Directory | Verified Checks |
| --- | --- | --- |
| **Frontend Web CI** (`frontend`) | `project/frontend` | Node.js 22 setup, ephemeral runner-only lockfile sync + `npm ci`, `npx tsc --noEmit`, `npm run lint`, Next.js production build |
| **Backend CI** (`backend`) | `project/backend` | JDK 21 (Temurin), `pgvector/pgvector:pg16` + `redis:7-alpine` service containers, digest-pinned `cgr.dev/chainguard/minio` container with health probes & `afab-receipts-test` bucket initialization, `mvn -B clean test` with `RUN_INTEGRATION_TESTS=true` |
| **Mobile Flutter CI** (`mobile`) | `project/mobile` | JDK 21 + Flutter `3.50.1` (`stable`) with caching, temporary `.env` copied from `.env.example`, `flutter pub get`, `dart format` check, `flutter analyze`, `flutter test`, `flutter build apk --debug` |
| **Docker Compose CI** (`docker`) | `project` | Docker & Compose CLI verification, temporary `.env` from `.env.example`, `docker compose config` & service dependency-graph assertions, image pulls & manifest verification, `postgres`/`redis`/`minio` startup + health probes, and `docker compose down -v` cleanup |

*Note: CI job status reflects real pass/fail checks on GitHub Actions; pre-existing codebase issues (such as stale integration-test migration version assertions or Dart formatting/deprecation checks) fail their respective jobs truthfully until fixed in dedicated application commits.*

---

## Security

- **Token & Session Architecture:** Short-lived JWT access tokens are kept strictly in JavaScript memory on Web (zero `localStorage` tokens; legacy keys are actively purged on load) and secure storage on Mobile. Long-lived refresh tokens are stored SHA-256 hashed in PostgreSQL and delivered in `HttpOnly`, `SameSite`, `Secure` cookies (`/api/v1/auth`) with rotation and token-family reuse revocation.
- **CSRF & Origin Defense:** Cookie-authenticated refresh/logout endpoints enforce double-submit CSRF validation (`afab_csrf` cookie paired with `X-CSRF-Token` header) and strict `Origin` verification.
- **Passwords, Lockout & 2FA:** Passwords use `BCryptPasswordEncoder(12)`, complemented by failed-login lockout thresholds and TOTP 2FA with backup codes.
- **Distributed Rate Limiting:** Redis-backed atomic Lua scripts (`DistributedRateLimiter`) throttle sensitive auth routes (`login`, `register`, `forgot-password`, `verify-email`, `otp`, `reset-password`, `refresh`) with configurable `fail_closed` / `fail_open` outage behavior and trusted-proxy IP resolution (`ClientIpResolver`).
- **Multi-Tenant Isolation:** Every business-owned query and mutation verifies active membership in `business_members` via `CurrentBusinessService` and `X-Business-Id`, rejecting cross-tenant access with `403 Forbidden`.
- **Fail-Fast Configuration & Sanitized Logs:** `SecurityConfigurationValidator` blocks insecure production startup (missing/placeholder `JWT_SECRET`, insecure cookies, or `AFAB_ALLOW_DEV_OTP=true` outside local/dev profiles). `LogSanitizer` strips tokens, OTPs, and sensitive email addresses from server logs.
- **Safe Account Deletion & Receipt Security:** Foreign keys use `ON DELETE RESTRICT` (`V21`) with preflight sole-owner checks and ownership transfer before anonymized soft deletion. Receipt uploads verify MIME type and binary magic bytes, enforce file-size caps, compute SHA-256 digests, and isolate objects under tenant-prefixed private MinIO keys.
- **Self-Hosted AI Privacy:** AI inference runs locally via Ollama (`gemma4:e4b` / `embeddinggemma-2:270m`), tenant-scoped in `pgvector`, with zero third-party LLM API calls and explicit user approval before any write action.

---

## Project Status

| Status | Modules & Capabilities |
| --- | --- |
| **Implemented** | Multi-tenant Auth (Email/Password, Google Sign-In, OTP verification, Password Reset, TOTP 2FA, Sessions), Multi-Workspace Switching & Ownership Transfer, Cash-Basis Dashboard, Transactions with Immutable FX Snapshots & Splits, Revenue & Expenses Ledgers, Real Invoices & Idempotent Payments, Multi-Tenant Customers, Financial Calendar, 166-Currency FX & Risk Simulator, Financial Reports (P&L, Cash Flow, Comparisons, CSV/PDF/XLSX Export), Private MinIO Receipt Storage, Notifications, Subscription Entitlements & Stripe Billing Integration, Self-Hosted Ollama Copilot & Business Memory, Pulse v2 & 6-Dimension Financial Health Guardian, Decision Lab Quick Builder & Visual Decision Flow Studio (DAG Canvas, 1,000-Path Monte Carlo, Goal-Seek Solver, Compare Arena), Appearance Customizer, Wet Signature Studio, Bilingual English & Arabic RTL across Web and Mobile. |
| **Partially Implemented** | **Budgets & Recurring Transactions:** Complete Spring Boot REST APIs and dedicated native Flutter Mobile screens (`/budgets`, `/recurring`); surfaced on Web via Dashboard, Calendar, Pulse, Copilot, and Decision Flow Studio rather than standalone Web `/dashboard/budgets` or `/dashboard/recurring` pages. **Settings Extensions:** Team/User Permissions, granular Notification Preferences, and External Integrations tabs are scaffolded as explicit "Coming Soon" views. **AI Narrative Synthesis:** Automatically degrades to deterministic rule-based analytics when a local Ollama server is not running. **Container Packaging:** Local Docker Compose mounts the backend source inside a Maven JDK 21 image; standalone production `Dockerfile`s are not yet tracked. |
| **Planned Improvements** | Dedicated standalone Web Budgets and Recurring management pages, multi-user Team Invitation & granular RBAC workflows, Savings Goals and Investment tracking modules, external Open-Banking / ERP connectors, production multi-stage `Dockerfile`s, and committed frontend `package-lock.json` synchronization. |

---

## Documentation

- [Project Foundation Overview (`project/README.md`)](project/README.md)
- [Shared Engineering Context (`project/Context/AFAB_AI_PROJECT_CONTEXT.md`)](project/Context/AFAB_AI_PROJECT_CONTEXT.md)
- [Backend Architecture & API Context (`project/Context/AFAB_BACKEND_CONTEXT.md`)](project/Context/AFAB_BACKEND_CONTEXT.md)
- [Frontend Architecture & UI Context (`project/Context/AFAB_FRONTEND_CONTEXT.md`)](project/Context/AFAB_FRONTEND_CONTEXT.md)
- [P0 & P1 Testing Guide (`project/P0_P1_TESTING_GUIDE.md`)](project/P0_P1_TESTING_GUIDE.md)
- [Backend Production Hardening Checklist (`project/backend/PRODUCTION_CHECKLIST.md`)](project/backend/PRODUCTION_CHECKLIST.md)
- [Frontend Design System (`project/frontend/DESIGN_SYSTEM.md`)](project/frontend/DESIGN_SYSTEM.md)
- [AFAB Master Design Specification (`project/design-system/afab/MASTER.md`)](project/design-system/afab/MASTER.md)
- OpenAPI 3 Contracts:
  - [`identity.openapi.yaml`](project/contracts/identity.openapi.yaml)
  - [`finance.openapi.yaml`](project/contracts/finance.openapi.yaml)
  - [`reports.openapi.yaml`](project/contracts/reports.openapi.yaml)
  - [`subscription.openapi.yaml`](project/contracts/subscription.openapi.yaml)
  - [`ai-decision-studio.openapi.yaml`](project/contracts/ai-decision-studio.openapi.yaml)

---

## Summary

**AFAB (`Jamil1TV/AFAB`)** demonstrates an end-to-end, security-hardened, bilingual (English & Arabic RTL) SaaS financial platform combining a **Java 21 / Spring Boot 4.1** modular monolith, a **Next.js 16** Web application, a **native Flutter** Mobile application, **PostgreSQL 16 + pgvector**, **Redis 7**, **MinIO**, and **self-hosted Ollama AI** — uniting deterministic cash-basis bookkeeping with visual DAG financial forecasting under one coherent architecture.
