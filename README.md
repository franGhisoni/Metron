# Metron — Personal Finance (ARS/USD)

Multi-user personal finance system for Argentina. Phase 1 foundation is in place:
auth, accounts (with credit-card statement logic), categories, transactions with dual
ARS/USD storage, and a 15-minute job that refreshes blue/oficial/MEP rates from
[dolarapi](https://dolarapi.com/). Frontend is a Vite PWA.

- `/backend` — Fastify + TypeScript + Prisma + Postgres + Redis
- `/frontend` — React + Vite + TanStack Query + Tailwind, installable as a PWA

The two projects are fully independent: no workspace root, no shared package.
Deploy each one separately (e.g. backend on Railway, frontend on Railway/Vercel/Cloudflare Pages).

## Prerequisites

- Node 20+
- pnpm 9+ (`corepack enable && corepack prepare pnpm@9.12.0 --activate`)
- Docker Desktop (for local Postgres + Redis)

## Local development

From the repo root:

```bash
# 1. Start Postgres + Redis (+ backend if you want it containerized)
docker compose up -d postgres redis

# 2. Backend
cd backend
cp .env.example .env      # then edit secrets if you want
pnpm install
pnpm prisma:generate
pnpm prisma:migrate --name init
pnpm dev                  # http://localhost:4000
```

In another terminal:

```bash
cd frontend
cp .env.example .env
pnpm install
pnpm dev                  # http://localhost:5173
```

The Vite dev server proxies `/api/*` → `http://localhost:4000`, so you don't need to
set `VITE_API_BASE_URL` in dev.

### Quick manual smoke test

```bash
# Register
curl -i -X POST http://localhost:4000/api/auth/register \
  -H 'content-type: application/json' \
  -d '{"email":"me@example.com","password":"supersecret","phone":"+5491100000000"}'

# Rates
curl http://localhost:4000/api/rates/current  # blue/oficial/mep
```

## Environment variables

### Backend (`backend/.env`)

| Variable | Description |
| --- | --- |
| `DATABASE_URL` | Postgres connection string |
| `REDIS_URL` | Redis connection string |
| `JWT_ACCESS_SECRET` | HS256 secret for access tokens (15 min TTL) |
| `JWT_REFRESH_SECRET` | HS256 secret for refresh tokens (7 day TTL) |
| `COOKIE_SECRET` | Used to sign the `metron_rt` httpOnly cookie |
| `CORS_ORIGIN` | Comma-separated list of allowed origins |
| `RATE_FETCH_INTERVAL_MS` | How often to poll dolarapi (default 15 min) |
| `DOLARAPI_BASE` | Override only if the API moves |

**Rotate all three secrets in production.** Generate with `openssl rand -hex 48`.

### Frontend (`frontend/.env`)

| Variable | Description |
| --- | --- |
| `BACKEND_URL` | Backend URL for the production nginx proxy. Use `https://api.metron.app` for a public API, or `backend:4000` when the platform provides an internal service hostname. |

## Architecture notes

### Money

All monetary values are stored as Prisma `Decimal` (Postgres `numeric`). Responses
serialize them as strings, and the frontend uses `decimal.js` for arithmetic. **Never
use JS floats for money.**

Every `Transaction` records `amountArs`, `amountUsd`, and the `exchangeRate` used at
entry time, so historical reports are stable even as rates move.

### Auth flow

- **Access token**: short-lived (15 min) JWT, returned in the JSON body, held in
  memory on the frontend, sent as `Authorization: Bearer …`.
- **Refresh token**: long-lived (7 d) JWT, sent as a signed httpOnly cookie scoped to
  `/api/auth`. Rotated on every `POST /api/auth/refresh`. Server-side refresh tokens
  are hashed (SHA-256) in the `RefreshToken` table and revoked on reuse.
- If the same refresh token is presented twice we treat it as a potential
  replay and revoke **all** of that user's refresh tokens.

### Credit card statements

Accounts of type `credit_card` require `closingDay`, `dueDay`,
`dueMonthOffset` (0 for the same month or 1 for the following month), and
`creditLimit`. The configured days repeat each month; days 29–31 are clamped
to the final day of shorter months. Existing cards using
`dueDaysAfterClosing` remain readable, but should be edited once to configure
a fixed due day. `GET /api/accounts/:id/credit-card-status` returns:

- Previous / current / next close dates
- Current and next due dates
- Current-statement total and next-statement total
- Utilization (current total ÷ credit limit)

Rule: a closed statement remains current until its due date. Purchases after
its close enter the next statement. The dates are recurring calendar rules;
bank changes for holidays or weekends require updating the card configuration.

### PWA

The frontend uses `vite-plugin-pwa` with Workbox. Authenticated API responses
are not cached offline. Drop your icons
in `frontend/public/icons/` before shipping (see the README there).

## Deploying to Railway

Deploy the backend and frontend as two separate Railway services:

1. **Backend**
   - Source: `/backend`
   - Build: Railway auto-detects the Dockerfile; no overrides needed.
   - Start command: `node dist/server.js` (baked into the image)
   - Release command: `pnpm prisma migrate deploy`
   - Add a Postgres plugin (Railway sets `DATABASE_URL` automatically) and a Redis
     plugin (set `REDIS_URL`).
   - Set `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `COOKIE_SECRET`, `CORS_ORIGIN`
     (your frontend domain), and any other env vars.
2. **Frontend**
   - Source: `/frontend`
   - Build: Dockerfile (serves the built SPA from nginx).
   - Set `BACKEND_URL` to the backend public URL or its internal platform hostname.

The browser calls the frontend's same-origin `/api` route, which nginx forwards to
the backend. This avoids browser CORS and cross-site cookie restrictions; configure
the backend's `CORS_ORIGIN` with the frontend's public URL anyway, so direct API
clients remain explicitly controlled.

## What's implemented (Phase 1)

- [x] Multi-user auth (register / login / refresh / logout / me)
- [x] Accounts CRUD incl. credit-card closing/due date logic
- [x] Transactions CRUD with dual ARS/USD storage
- [x] Categories CRUD (defaults seeded on registration)
- [x] Exchange rates: blue/oficial/MEP, 15 min Redis cache + history in DB
- [x] Monthly summary + 30-day cashflow forecast endpoints
- [x] WhatsApp webhook stub (`POST /api/webhooks/whatsapp`)
- [x] Frontend: auth, dashboard shell, transactions list + quick-add,
      accounts with credit-card widget, settings placeholder
- [x] PWA manifest + service worker (API `GET` caching)

## What's implemented (Phase 2)

- Global ARS/USD display toggle persisted in localStorage
- Dashboard charts: income vs expenses, net worth history, category donut
- Reports page with month selector, month-over-month comparison, and category variance
- Cashflow forecast with pending/scheduled transactions and virtual recurring expansion
- Liquidity alert banner
- Credit-card debt widget split by ARS/USD
- Functional settings for phone, preferred currency, liquidity threshold, and 50/30/20 opt-in
- 50/30/20 dashboard tracker

## What's next

Goal planning now includes monthly contributions, an estimated effective annual
return, compound-growth projections, monthly balance check-ins and comparison
against income/expense averages from up to six completed months. See the
[financial usefulness review](docs/MEJORAS_FINANCIERAS.md) for implemented changes
across all seven sections, calculation assumptions and follow-up priorities.

Apply the `20261018020000_goal_planning` database migration before serving the new
frontend. `pnpm test:goals` runs unit tests; to include PostgreSQL integration tests,
set `METRON_TEST_DATABASE_URL` to a dedicated local database ending in `_test`
with migrations already applied.

### Investment quotes (Yahoo Finance)

The Investments page includes **Actualizar cotizaciones**, backed by authenticated
`POST /api/investments/refresh-prices`. No API key or paid subscription is needed
for this implementation. It uses Yahoo's unofficial chart endpoint; availability
and continued free access are not guaranteed. Data may be delayed. Check Yahoo's
data usage terms before distributing it in a commercial product.

Use the exact Yahoo ticker: `AAPL` for a US stock, `GGAL.BA` for a Buenos Aires
stock, `BTC-USD` for crypto. CEDEARs require their local `.BA` ticker and an ARS
quote; the US underlying price is never substituted. Unsupported symbols, bonds
(which may quote per 100 nominal units), FCI, fixed deposits and other assets
retain manual prices. Coverage depends on Yahoo.

Quotes are cached in Redis for 15 minutes, have an 8-second request timeout, and
are rejected if invalid, in an unsupported currency, or older than seven days.
Refresh accepts at most two requests per minute per client. Conversion uses
Metron's current stored/cached blue rate, which can itself be dated; purchase
prices and purchase exchange rates remain unchanged. The displayed price date
is Yahoo's market timestamp. Newer saved valuations and concurrent edits are
preserved, and the page reports skipped/failed positions individually.

Validation: `cd backend`, `pnpm build`, then
`node --test tests/investmentQuotes.test.mjs`. Frontend: `cd frontend`, `pnpm build`.

Next planning work: category budgets, traceable allocation of funds to goals,
inflation scenarios, and complete paginated reports. See the review above for
scope and acceptance criteria.

The WhatsApp integration will land in Phase 5 via n8n → the existing
`POST /api/webhooks/whatsapp` stub.
