# Roadmap & continuation checklist

This file tracks progress against the full product specification (18 phases). It is kept honest: ✅ means implemented and tested, 🟡 means partly done, ⬜ means not started.

## Completed milestones

| # | Milestone | Commit |
|---|---|---|
| M0 | Git baseline, `.gitignore` for secrets and exports | `70742eb` |
| M1 | Backend hardening: ownership checks, env config, validation, security middleware, logging, health checks, tests | `2613593` |
| M2 | Frontend foundation: shared API config, session-login fix, real metrics, lint clean | `aae61bb` |
| M3 | Budgets (backend aggregation + UI + tests) | `9ebdbeb` |
| M4 | Dependency fixes, previous-period comparison fix, CI, docs | `ad62c63` |

### Bugs found and fixed during the audit

- **Broken object-level authorization:** any logged-in user could delete any other user's income or expense by ID.
- **Hardcoded JWT secret** (`'your_jwt_secret_here'`) in source, so anyone could forge tokens.
- **Shared export file on disk:** concurrent downloads could serve one user's spreadsheet to another.
- **Login without "Remember me" broke the app:** the token went to `sessionStorage`, but 6 files only read `localStorage`.
- **Fake metrics:** a hardcoded "+12.5%" income change, and a "100% increase" whenever the previous period was empty.
- **Previous-period comparison always empty:** the dashboard searched the current-period list for last period's data.
- **Weekly range started at the current time of day,** not midnight, so earlier Sunday transactions were dropped.
- **Floating-point totals,** e.g. `0.1 + 0.2 = 0.30000000000000004`.
- **`Navbar` called an undefined `setUser`.**
- **32 known dependency vulnerabilities reduced to 1** (`xlsx`, no npm fix available).

---

## Next milestones (recommended order)

### M5: Transactions API v2 and money storage
- [ ] `GET /api/transactions` with pagination, filters (date range, type, category, amount range) and text search; keep the old endpoints for compatibility
- [ ] Migration script: add `amountPaise` (integer) alongside `amount`, backfill, then read from `amountPaise`. Idempotent and reversible.
- [ ] Payment method, merchant and notes fields (optional, backward compatible)
- [ ] Move dashboard figures to backend aggregation (`/api/analytics/summary`), and stop sending the full history to the browser
- [ ] Fix the two remaining React-hook lint warnings

### M6: CSV import & export
- [x] Upload (multer, memory only, size/type limits, binary sniffing), column mapping UI, preview
- [x] Normalise dates and amounts, debit/credit columns, Dr/Cr suffixes, and UPI/NEFT descriptions
- [x] Duplicate detection: fingerprint = hash(type, date, amount, normalised description, in-file ordinal) with a per-user unique index. Re-importing the same file creates nothing.
- [x] Import summary with a rejected-rows report
- [x] Tests with fixture CSVs, including Indian bank formats

### M7: Accounts, transfers, refunds
- [x] `Account` model (bank, cash, card, wallet) with opening balance
- [ ] Unified `Transaction` model with `type: income | expense | transfer | refund`; migrate income and expense collections
- [x] Transfers excluded from income and expense totals. Each transfer is one document, so it's atomic without a multi-document transaction.
- [x] Balance consistency tests (total = opening + income − expenses)

### M8: Recurring payments, bills & EMIs
- [x] Recurrence rules (daily, weekly, monthly, yearly), pause/resume/cancel
- [x] Scheduled generation (hourly in-process scheduler + on read) with idempotency (`ruleId + occurrenceDate` unique index), so retries never duplicate. BullMQ + Redis would replace the in-process timer for multi-instance deployments.
- [ ] Upcoming-payments calendar, EMI amortisation calculator
- [x] Entries record the expected amount; the UI states the app isn't connected to a bank

### M9: Analytics & reports
- [x] Aggregation endpoints: cash flow by month, category and merchant trends, MoM and YoY, largest expenses, recurring vs discretionary
- [x] Financial-year (April–March) report preset
- [x] CSV and PDF report downloads
- [ ] Index review based on real query plans (`explain()`), with before/after timings

### M10: AI assistant v2
- [x] Provider interface (`services/ai/`) with Gemini (free) and Claude adapters
- [x] Data minimisation: aggregates + budget status + 60 recent rows instead of raw history
- [ ] Tool calling against deterministic analytics services (`get_spending`, `compare_periods`, `budget_status`) instead of sending raw transactions
- [ ] Mark answers as calculated fact, estimate or recommendation, and show the source period
- [ ] Per-user token budget, conversation storage with a retention setting
- [x] Tests with a mocked provider

### M11: Smart categorisation
- [x] Merchant → category rules (system), UPI description parser · [ ] per-user rules
- [ ] Learn from user corrections as user rules. Never override a category the user confirmed.
- [ ] Optional LLM fallback returning `{ category, confidence, reason }`

### M12: Forecasting
- [x] 30/60/90-day cash-flow projection: recurring obligations + median weekly discretionary spend, with a percentile band
- [x] "Not enough history" state (incl. sparse logs), median for outlier resistance, explained assumptions
- [x] Back-test (predict the last 4 weeks from earlier data), shown in the UI and covered by tests

### M13: Goals, net worth, investments
- [x] Savings goals with contributions and an estimated completion date from the actual contribution rate
- [x] Assets and liabilities, monthly net-worth snapshots
- [x] Manually entered holdings with cost basis and gain/loss · [ ] market data via a configured provider

### M14: Auth & security v2
- [ ] HttpOnly, Secure, SameSite cookies with short-lived access tokens and rotating refresh tokens (revocation list), plus CSRF protection
- [ ] Password reset via email (token hashed, single use, expiring)
- [ ] Session/device list and "sign out everywhere"
- [ ] Account deletion and full data export
- [ ] Replace `xlsx` with SheetJS's CDN build (≥ 0.20.2) or `exceljs`

### M15: UI/UX redesign
- [x] Separate app shell (collapsible sidebar, top bar with search, mobile drawer); pages no longer render inside the dashboard
- [x] Dark mode with persistence (palette remap + toggle)
- [x] Design tokens, accessible components (focus states, labels, contrast, native `<dialog>`, keyboard menus and segmented controls)
- [x] Dashboard redesign: KPI cards with comparisons and sparklines, cash flow, category donut, budgets, net worth trend, goals
- [x] Unified transactions page: search, filters and sort in the URL, pagination, bulk delete with confirmation, CSV/Excel export, detail drawer, account selector in the form
- [x] Landing page · [ ] onboarding
- [x] Route-level code splitting; Excel library loaded only on export; Framer Motion and react-modal removed (main bundle 532 kB → 406 kB)
- [ ] Frontend component tests (Vitest + Testing Library) and Playwright end-to-end tests (register → add transaction → create budget)

### M16: DevOps & deployment
- [x] Dockerfiles (API; multi-stage web with Nginx) and `docker-compose.yml` (MongoDB, API, web), built in CI
- [ ] OpenAPI spec + Swagger UI at `/api/docs`
- [ ] Deploy: frontend on Vercel or Netlify, API on Render or Railway, MongoDB Atlas. Set `NODE_ENV=production`, `TZ`, `CORS_ORIGINS`.
- [ ] Error monitoring hook (e.g. Sentry), backup and restore guide

---

## Phase coverage at a glance

| Phase | Status |
|---|---|
| 1 Audit & architecture | 🟡 Layered backend, validation, errors, logging and health checks done. OpenAPI pending. |
| 2 UI/UX redesign | ✅ Design system, app shell, dashboard, transactions, all pages, light/dark, responsive to 320px. Onboarding pending. |
| 3 Data model | 🟡 Indexes and validation added. Accounts, unified transactions and paise storage pending. |
| 4 Transactions | ✅ CRUD validated and owner-scoped; search, filters, pagination, bulk delete, export, CSV import. |
| 5 Budgets | ✅ Core done. Custom periods and rollover pending. |
| 6 Analytics | 🟡 Dashboard and overview aggregation. Reports pending. |
| 7 AI assistant | 🟡 Secure, read-only, rate limited, provider-agnostic (Gemini/Claude). Tool calling pending. |
| 8 Categorisation | ⬜ |
| 9 Forecasting | ⬜ |
| 10 Import & OCR | ⬜ |
| 11 Recurring | ⬜ |
| 12 Goals & net worth | ⬜ |
| 13 Indian features | 🟡 INR formatting. FY, UPI, GST and EMI pending. |
| 14 Security | 🟡 Major issues fixed. Cookies, refresh tokens and reset pending. |
| 15 Performance | 🟡 Indexes, compression, aggregation for budgets. Pagination and code splitting pending. |
| 16 Testing | 🟡 Backend 109 tests, 92% line coverage, CI. Frontend and e2e pending. |
| 17 DevOps | 🟡 Deployed (Vercel + Render + Atlas), CI passing, env validation, health checks. Docker pending. |
| 18 Docs | 🟡 README, roadmap and interview guide. Screenshots and OpenAPI pending. |
