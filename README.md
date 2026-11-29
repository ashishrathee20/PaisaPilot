# PaisaPilot: AI-Powered Personal Finance Tracker

[![CI](https://github.com/ashishrathee20/PaisaPilot/actions/workflows/ci.yml/badge.svg)](https://github.com/ashishrathee20/PaisaPilot/actions/workflows/ci.yml)

**Live demo:** https://paisa-pilot-blond.vercel.app
(the free backend sleeps when idle, so the first request can take up to a minute)

**Author:** Ashish Rathee · [Portfolio](https://portfolio-ochre-phi-rs0vmljfgq.vercel.app) · [LinkedIn](https://in.linkedin.com/in/ashish-rathee-4647943a3)

A full-stack MERN application for tracking income and expenses, setting budgets, and understanding spending, with INR formatting and an optional AI assistant.

The project is being developed incrementally towards a production-grade personal finance platform. This README describes **what is actually implemented today**. Planned work is listed separately in [docs/ROADMAP.md](docs/ROADMAP.md).

> Screenshots: _add `docs/screenshots/dashboard.png`, `budgets.png` and `login.png` here._

---

## Features

| Area | Status | Notes |
|---|---|---|
| Registration, login, profile, password change | ✅ Implemented | bcrypt (cost 12), JWT (HS256) with expiry, generic login errors |
| Income & expense tracking | ✅ Implemented | Add, edit, delete, categories, dates; validated server-side |
| Dashboard | ✅ Implemented | Balance, 30-day income/expense, savings rate, category breakdown, charts, period comparisons |
| Daily / weekly / monthly / yearly views | ✅ Implemented | Server-side date ranges, start at local midnight |
| Budgets | ✅ Implemented | Weekly or monthly, per category or overall; progress, daily allowance, alert thresholds, pace estimate, pause/resume/archive, suggestions from history |
| Excel export | ✅ Implemented | Generated in memory per request |
| INR formatting | ✅ Implemented | ₹ with Indian digit grouping (₹1,23,456) |
| AI Help assistant | ✅ Implemented (optional) | Google Gemini (free tier) or Claude, chosen in `.env`; backend-only key; read-only; sees a 12-month summary and budget status; disabled cleanly when no key is set |
| Automated tests | ✅ Implemented | 109 backend tests (unit + API + cross-user isolation + concurrency + AI with a mocked provider), 92% line coverage |
| CI | ✅ Passing | GitHub Actions runs backend tests and frontend lint + build on every push |
| Accounts & transfers | ✅ Implemented | Bank/cash/card/wallet accounts with opening balances; transfers are single atomic documents and never income or spending; untagged transactions belong to the default account (no data migration needed); one default per user enforced by a partial unique index; ownership checked when tagging transactions |
| Refunds | ⏳ Planned | See roadmap |
| CSV / bank statement import | ✅ Implemented | Preview with auto-detected columns (debit/credit or signed amount, Dr/Cr), Indian date/amount formats, UPI narration cleanup, merchant-based categories, rejected-row report; re-importing is safe (per-user fingerprint unique index) |
| Receipt scanning | ✅ Implemented | Photo → Gemini/Claude vision → validated JSON; totals reconciled in paise, dates/currency checked, warnings shown; user reviews before saving; images sniffed by magic bytes and never stored |
| Recurring payments, bills & EMIs | ✅ Implemented | Daily/weekly/monthly/yearly rules generate entries when due (on read + hourly scheduler); idempotent via a unique (rule, occurrence) index; month-end clamping; pause skips the paused period; end dates for EMIs; monthly/yearly commitment totals |
| Savings goals | ✅ Implemented | Targets, contributions, required monthly amount for a target date, completion estimate from recent pace (only with enough history) |
| Net worth | ✅ Implemented | Manually valued assets and liabilities, investment gain/loss, allocation, stale-value flags, monthly snapshots |
| Reports | ✅ Implemented | CSV export (formula-injection safe) and PDF summary (totals, savings rate, categories, month by month, largest expenses) for any period, incl. Indian financial year |
| Analytics | ✅ Implemented | Server-side aggregation: 12-month cash flow and savings rate, category trends, top merchants, weekday pattern, recurring vs discretionary, fair month-to-date comparison, year-over-year |
| Forecasting | ✅ Implemented | 30/60/90-day balance projection: scheduled recurring items + median weekly everyday spending with a 20th–80th percentile range; needs real history; irregular income excluded; self back-test over the last 4 weeks |
| Dark mode | ✅ Implemented | Toggle in the top bar; follows the system setting until you choose; no flash on load |
| Landing page | ✅ Implemented | Public homepage for logged-out visitors with light/dark screenshots |
| UI redesign | ✅ Implemented | Design system (tokens, accessible components), collapsible app shell, new dashboard, unified transactions page with filters in the URL, bulk actions and CSV/Excel export, responsive from 320px, light and dark themes |
| Deployment | ✅ Live | Frontend on Vercel, API on Render, MongoDB Atlas. See [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) |
| Docker | ✅ Implemented | `docker compose up --build` runs MongoDB + API + web; images built in CI |

---

## Tech stack

**Frontend:** React 19, Vite, React Router, Tailwind CSS 4 (design tokens), Recharts, Axios, react-toastify
**Backend:** Node.js 20+, Express 5, Mongoose 9 (MongoDB), Zod, Pino, Helmet, express-rate-limit
**AI:** provider layer over Google Gemini (`@google/genai`, free tier) and Anthropic Claude (`@anthropic-ai/sdk`), both optional
**Testing:** Vitest, Supertest, mongodb-memory-server
**Tooling:** ESLint, GitHub Actions

---

## Architecture

```mermaid
flowchart LR
    subgraph Browser
        UI[React SPA<br/>pages + components]
        API[lib/api.js<br/>base URL, token, 401 handling]
        UI --> API
    end

    subgraph Server["Express API (modular monolith)"]
        MW[helmet · CORS allowlist · compression<br/>rate limits · pino logging]
        AUTH[auth middleware<br/>JWT verify → req.user]
        VAL[validate middleware<br/>zod → req.valid]
        CTRL[controllers<br/>HTTP in/out only]
        SVC[services<br/>business rules, money math]
        ERR[central error handler]
        MW --> AUTH --> VAL --> CTRL --> SVC
        CTRL -.errors.-> ERR
    end

    DB[(MongoDB<br/>users · incomes · expenses · budgets)]
    LLM[Gemini or Claude API]

    API -- HTTPS JSON --> MW
    SVC -- Mongoose, always scoped by userId --> DB
    SVC -- read-only financial summary --> LLM
```

**Request flow:** every private route passes through `auth` (verifies the JWT and loads the user), then `validate` (parses, coerces and strips unknown fields with Zod). Controllers stay thin and call services. Every service query includes `userId`, so ownership is enforced at the data-access layer, not by trusting IDs from the client.

### Backend layout

```
backend/
├── app.js                 # builds the Express app (no listen) → testable
├── server.js              # connects DB, listens, graceful shutdown
├── config/  env.js        # validated environment (fails fast on bad config)
│            db.js
├── lib/     logger.js     # pino, with secrets redacted
│            errors.js     # AppError + helpers
├── middleware/            # auth, validate, rateLimiters, errorHandler
├── validators/            # zod schemas per resource
├── models/                # mongoose schemas + indexes
├── services/              # business logic (transactions, budgets)
├── controllers/           # HTTP adapters
├── routes/
├── utils/   money.js      # integer-paise arithmetic
│            dateFilter.js
├── scripts/ dev-memory-server.js
└── tests/                 # vitest + supertest + in-memory MongoDB
```

### Data model

```mermaid
erDiagram
    USER ||--o{ INCOME : owns
    USER ||--o{ EXPENSE : owns
    USER ||--o{ BUDGET : owns
    USER { ObjectId _id string name string email "unique" string password "bcrypt hash" }
    INCOME { ObjectId userId string description number amount "rupees, 2dp" string category date date }
    EXPENSE { ObjectId userId string description number amount "rupees, 2dp" string category date date }
    BUDGET { ObjectId userId string category "null = overall" number amount string period "weekly|monthly" array alertThresholds string status "active|paused" bool archived }
```

Indexes: `{userId, date}` and `{userId, category, date}` on incomes and expenses. On budgets, a **partial unique index** on `{userId, period, category}` where `archived: false`, so there is one live budget per slot, enforced by the database even under concurrent requests.

---

## Key engineering decisions

- **Money is computed in integer paise.** Amounts are stored as rupee numbers (kept for compatibility with existing data) but rounded to whole paise on input. Every sum, average and difference is done on integers, so `0.1 + 0.2` is exactly `0.3`. Moving storage to integer paise or `Decimal128` is on the roadmap.
- **Ownership is enforced in queries, not handlers.** `findOneAndUpdate({ _id, userId })` means another user's ID simply returns 404. Tests try exactly this for every resource.
- **Budget spending is never stored.** It is always aggregated from expense records, so budgets can't drift out of sync with transactions.
- **One design system, one data source in the UI.** Colours are semantic tokens (`bg-surface`, `text-ink`, `text-positive`) that switch for dark mode in one place; dialogs use the native `<dialog>` element for focus trapping and Escape. A single `FinanceProvider` loads transactions and accounts, so the dashboard, transaction list and income/expense pages always agree, and all of a dashboard's widgets follow one date range.
- **Estimates are labelled and gated.** The budget pace projection only appears after 3 days of the period and is shown as an estimate. Comparisons with an empty previous period say "no data" instead of inventing a percentage.
- **The AI is read-only, optional and swappable.** A small provider interface (`services/ai/`) hides the SDK, so Gemini and Claude are a `.env` switch. The key stays on the server. The model receives a 12-month aggregate summary, budget status and only the 60 most recent rows of the user's own data (data minimisation). The feature reports "not configured" rather than returning fake answers.
- **Modular monolith.** One deployable with clear layers. Microservices would add operational cost with no benefit at this scale.

---

## API

All private routes need `Authorization: Bearer <token>`. Errors share one shape: `{ "success": false, "message": "...", "errors"?: [{ "field", "message" }] }`.

| Method | Path | Description |
|---|---|---|
| GET | `/api/health` | Liveness |
| GET | `/api/ready` | Readiness (database connected) |
| POST | `/api/user/register` | `{ name, email, password }` → `{ token, user }` |
| POST | `/api/user/login` | `{ email, password }` → `{ token, user }` |
| GET | `/api/user/me` | Current user |
| PUT | `/api/user/profile` | `{ name, email }` |
| PUT | `/api/user/password` | `{ currentPassword, newPassword }` |
| POST | `/api/income/add` · `/api/expense/add` | `{ description, amount, category, date }` |
| GET | `/api/income/get` · `/api/expense/get` | All of the user's records, newest first |
| PUT | `/api/income/update/:id` · `/api/expense/update/:id` | Partial update |
| DELETE | `/api/income/delete/:id` · `/api/expense/delete/:id` | Delete own record |
| GET | `/api/income/overview?range=` · `/api/expense/overview?range=` | `daily` · `weekly` · `monthly` · `yearly` totals |
| GET | `/api/income/downloadexcel` · `/api/expense/downloadexcel` | `.xlsx` export |
| GET | `/api/dashboard` | Current-month summary and category breakdown |
| GET | `/api/budgets?includeArchived=` | Budgets with computed progress |
| POST | `/api/budgets` | `{ category \| null, amount, period?, name?, alertThresholds? }` |
| PUT | `/api/budgets/:id` | `{ amount?, name?, alertThresholds? }` |
| PATCH | `/api/budgets/:id/status` | `{ status: "active" \| "paused" }` |
| DELETE | `/api/budgets/:id` | Archive (soft delete) |
| GET | `/api/budgets/suggestions` | Suggested monthly limits from the last 3 complete months |
| GET · POST | `/api/recurring` | List rules (with upcoming dates and commitment totals) · create a rule (backfills anything already due) |
| PUT · PATCH | `/api/recurring/:id` · `/api/recurring/:id/status` | Edit amount/description/category/end date · pause, resume or cancel |
| GET · POST | `/api/goals` | List goals with progress · create a goal |
| PUT · DELETE | `/api/goals/:id` | Edit or archive · delete |
| POST · DELETE | `/api/goals/:id/contributions[/:contributionId]` | Add · remove a contribution |
| POST | `/api/import/preview` | Multipart `file` (CSV ≤ 2 MB, ≤ 5,000 rows) [+ `mapping`] → detected columns, sample rows, parsed preview |
| POST | `/api/import/commit` | Multipart `file` + `mapping` → imported / duplicates skipped / rejected rows |
| GET | `/api/reports/transactions.csv?from=&to=` | Transactions as CSV |
| GET | `/api/reports/summary.pdf?from=&to=` | PDF summary report |
| GET | `/api/analytics/overview?months=` | Cash flow, categories, merchants, comparisons (3–24 months) |
| GET | `/api/analytics/forecast?horizon=` | 30, 60 or 90-day projection with range, components, assumptions and back-test |
| POST | `/api/receipts/scan` | Multipart `image` (JPEG/PNG/WebP ≤ 5 MB) → extracted merchant, date, items, totals, warnings (nothing saved) |
| GET · POST | `/api/networth` · `/api/networth/items` | Totals, allocation, history · add an asset or liability |
| PUT · DELETE | `/api/networth/items/:id` | Update value (re-dates the valuation) · delete |
| GET · POST | `/api/accounts` | Accounts with balances (creates the default account on first use) · add an account |
| PUT · PATCH · DELETE | `/api/accounts/:id` · `/:id/default` · `/:id` | Edit · make default · archive |
| GET · POST · DELETE | `/api/accounts/transfers[/:id]` | List · record · delete a transfer |
| POST | `/api/ai/chat` | `{ messages: [{ role, content }] }` → `{ reply }` |

Example budget response item:

```json
{
  "_id": "…", "category": "Food", "amount": 6000, "period": "monthly",
  "alertThresholds": [50, 75, 90, 100], "status": "active",
  "progress": {
    "spent": 5350, "remaining": 650, "percentUsed": 89.2,
    "daysLeft": 3, "dailyAllowance": 216.66,
    "projectedSpend": 5732.14, "projectedOverBy": 0,
    "alertLevel": 75, "state": "warning"
  }
}
```

---

## Getting started

**Prerequisites:** Node.js 20+, and a MongoDB database (MongoDB Atlas free tier works; see [backend/README.md](backend/README.md)).

```bash
# 1. Backend
cd backend
cp .env.example .env          # then fill in MONGO_URI and JWT_SECRET
npm install
npm run dev                   # http://localhost:4000

# 2. Frontend (new terminal)
cd frontend
cp .env.example .env          # optional: VITE_API_URL, defaults to http://localhost:4000
npm install
npm run dev                   # http://localhost:5173
```

Generate a JWT secret with:

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

**No database handy?** `node scripts/dev-memory-server.js` (in `backend/`) runs the API against a temporary in-memory MongoDB. Data disappears on exit.

### With Docker

```bash
docker compose up --build      # web on http://localhost:8080, API on http://localhost:4000
docker compose down -v         # stop and delete the local database volume
```

The stack is MongoDB 7, the API (non-root Node 20 image with a health check) and the web app (static build served by Nginx with SPA fallback). Ports clash with a local dev server? Use `API_PORT=4400 WEB_PORT=8480 docker compose up --build`. Add `GEMINI_API_KEY=...` to a `.env` file beside `docker-compose.yml` to enable AI Help.

### Environment variables

| Variable | Required | Purpose |
|---|---|---|
| `MONGO_URI` | yes | MongoDB connection string |
| `JWT_SECRET` | yes | ≥ 32 random characters |
| `JWT_EXPIRES_IN` | no | Token lifetime, default `24h` |
| `CORS_ORIGINS` | no | Comma-separated frontend origins, default `http://localhost:5173` |
| `PORT` | no | Default `4000` |
| `NODE_ENV` | no | `development` / `production` |
| `TZ` | recommended in production | e.g. `Asia/Kolkata`, so week and month boundaries match your users |
| `AI_PROVIDER` | no | `gemini` or `claude`; empty = Gemini if its key is set, else Claude |
| `GEMINI_API_KEY` | no | Enables AI Help with Google Gemini (free key at aistudio.google.com/apikey) |
| `GEMINI_MODEL` | no | Model, or comma-separated fallbacks tried in order when one is busy. Default `gemini-3.5-flash-lite,gemini-3.8-flash` (fast first, stronger as backup) |
| `ANTHROPIC_API_KEY` | no | Enables AI Help with Claude (paid) |
| `VITE_API_URL` (frontend) | no | Backend URL used at build time |

The server validates these at startup and exits with a clear message if something is missing.

---

## Testing

```bash
cd backend && npm test        # 109 tests, in-memory MongoDB and a fake AI provider; no real database or AI calls
cd frontend && npm run lint && npm run build
```

What the backend suite covers:

- **Auth:** hashing, duplicate and invalid sign-ups, identical login errors, NoSQL-operator injection, forged and expired tokens, password change.
- **Data isolation:** for income, expenses and budgets, a second user tries to read, update, delete and archive the first user's records by exact ID, and must get 404 with the data untouched.
- **Validation:** negative, zero and non-numeric amounts, blank fields, bad dates, unknown fields stripped, `userId` injection ignored.
- **Money:** float-drift cases, paise rounding, overview totals.
- **Budgets:** period boundaries, progress maths, thresholds, projections, concurrency (5 simultaneous creates → exactly 1 succeeds), suggestions.
- **Platform:** health and readiness, security headers, CORS allowlist, JSON error format.
- **AI:** only the requesting user's data reaches the provider, exact paise totals, history sanitising, refusal and error mapping (with a fake provider).

The suite passes with `TZ=Asia/Kolkata` and `TZ=UTC`. `npm run test:coverage` reports **92% line coverage** of the backend (89% statements, 76% branches; `server.js` and scripts excluded).

---

## Security

- Passwords hashed with bcrypt (cost 12). Login gives the same error for an unknown email and a wrong password.
- JWT secret from the environment, HS256 only, with expiry. An expired token signs the user out on the client.
- Every query is scoped to the authenticated user. Cross-user access is covered by tests.
- Zod validation on every input. Mongo operators in input (e.g. `{ "$ne": null }`) are rejected.
- Helmet security headers, CORS allowlist, request size limits, rate limits on auth (20 per 15 min), AI (30 per hour) and all API routes.
- Logs redact authorization headers, passwords and tokens.
- Exports are built in memory per request, never written to shared disk.
- `.env` is git-ignored. Only `.env.example` with placeholders is committed.

**AI privacy:** on Gemini's free tier, Google may use prompts to improve its products. Use a paid tier (or Claude) for real users' data.

**Known gaps** (tracked in the roadmap): tokens are stored in browser storage rather than HttpOnly cookies, there's no refresh-token rotation, password reset, or account deletion and data export yet, and `xlsx` has an advisory with no npm fix (this app only writes spreadsheets, never parses uploaded ones).

---

## Known limitations

- Amounts are stored as rupee numbers. All calculations are exact in paise, but storage migration to integer paise is pending.
- A single currency (INR).
- Week and month boundaries use the server's timezone (`TZ`). There is no per-user timezone yet.
- The frontend loads the full transaction list once (shared by every page through one provider) and filters it in the browser, with totals in integer paise. Fine for personal-scale data; server-side pagination would be the next step for very large histories.
- No frontend component tests yet; UI flows are checked end to end in a real browser during development.

---

## Project docs

- [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md): deploy to Render + Vercel + MongoDB Atlas
- [docs/ROADMAP.md](docs/ROADMAP.md): milestone plan and continuation checklist
- [docs/INTERVIEW_GUIDE.md](docs/INTERVIEW_GUIDE.md): how the implemented parts work and why
- [backend/README.md](backend/README.md): MongoDB Atlas setup and troubleshooting
