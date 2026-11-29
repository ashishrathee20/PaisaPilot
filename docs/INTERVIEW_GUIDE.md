# Technical interview guide

How the implemented parts of PaisaPilot work, and why they were built this way. Each answer points to the code, so you can open it during a walkthrough.

---

### 1. Walk me through the architecture.

A React SPA talks to an Express API over JSON. MongoDB is accessed through Mongoose. The backend is a **modular monolith** with layers:

`routes → middleware (auth, validate) → controllers → services → models`

- **Controllers** only translate HTTP into service calls ([transactionController.js](../backend/controllers/transactionController.js)).
- **Services** hold the business rules and money maths ([budgetService.js](../backend/services/budgetService.js)).
- `app.js` builds the app without listening, so tests run the real app in-process with Supertest against an in-memory MongoDB.

**Why not microservices?** A single team and a single database, with no independent scaling needs. Splitting would add network failure modes, deployment cost and distributed data consistency problems with no benefit. The layering keeps a later split possible.

### 2. How do you stop one user from seeing another user's data?

Ownership lives in the **query**, not in an `if` after the fetch:

```js
Model.findOneAndDelete({ _id: id, userId })   // services/transactionService.js
```

If the ID belongs to someone else, the query matches nothing and the API returns 404. That also avoids revealing that the record exists. `userId` always comes from the verified JWT (`req.user`), never from the request body. Zod strips unknown fields, so a client sending `userId` can't write into another account.

The original code had `findByIdAndDelete(id)` with no owner check. The tests in [transactions.test.js](../backend/tests/transactions.test.js) and [budgets.test.js](../backend/tests/budgets.test.js) have a second user attempt read, update, delete and archive by exact ID. I confirmed they fail when the old code is put back.

### 3. How do you handle money without floating-point errors?

In JavaScript, `0.1 + 0.2 === 0.30000000000000004`. In [utils/money.js](../backend/utils/money.js):

- Inputs are rounded to whole paise at validation time.
- Every sum, average and difference is computed on **integer paise**, then converted to rupees once for output.
- `toPaise` applies `toFixed(4)` before rounding, because `10.005 * 100` is `1000.4999…` in binary floating point.
- In aggregations: `$sum: { $round: [{ $multiply: ["$amount", 100] }, 0] }`.

**Trade-off:** storage is still rupee numbers, for compatibility with existing data. The roadmap has an idempotent migration to an `amountPaise` integer field. `Decimal128` was considered, but integers are simpler to index and aggregate and are exact for a single currency.

### 4. How do budgets work?

- A budget stores only the **limit and rules** (category or overall, weekly or monthly, alert thresholds, status). Spending is **never stored**. It's aggregated from expenses on every read, so it can't drift out of sync when transactions are edited.
- `listBudgets` runs **one aggregation per distinct period** (at most two), grouping by category, instead of one query per budget.
- `computeProgress` is a pure function, unit-tested at fixed dates. It returns spent, remaining, % used, days left, daily allowance (`remaining ÷ days left including today`), and the highest alert threshold crossed.
- The **pace projection** (`spent ÷ elapsed days × total days`) only appears after 3 days and is labelled as an estimate. Too little data gives misleading numbers.
- **Suggestions** average the last 3 *complete* months. Months with no expenses are treated as missing data, not ₹0, which would drag the suggestion down.

### 5. How do you prevent duplicate budgets, including race conditions?

A check-then-insert in application code has a race: two requests both see "no budget", then both insert. Instead, there's a **partial unique index**:

```js
{ userId: 1, period: 1, category: 1 }, { unique: true, partialFilterExpression: { archived: false } }
```

The database rejects the second insert (error code 11000), which the service turns into a 409. Archived budgets are excluded, so history is kept and the slot can be reused. A test fires 5 concurrent creates and asserts that exactly 1 succeeds.

### 6. How is authentication implemented, and what would you improve?

- bcrypt with cost 12. JWT HS256 signed with a secret from validated env config (the original had it hardcoded). The algorithm is pinned on verify, and tokens expire.
- Login returns the same message for an unknown email and a wrong password, to prevent account enumeration. Auth routes are rate limited.
- On the client, a 401 interceptor clears storage and redirects to login.

**Improvements I'd make next:** move tokens out of `localStorage` (readable by any XSS) into HttpOnly, Secure, SameSite cookies, with short-lived access tokens, rotating refresh tokens and a revocation list, plus CSRF protection. Also password reset with hashed single-use tokens.

### 7. How is input validated?

Zod schemas per resource ([validators/](../backend/validators/)) run in a `validate` middleware. The parsed result goes on `req.valid`, so controllers never touch raw input. Validation:

- coerces types,
- trims strings,
- rounds amounts,
- rejects Mongo operator objects (`{ "$ne": null }` fails `z.string()`, which blocks NoSQL injection),
- strips unknown keys.

The error format is consistent: `{ success: false, message, errors: [{ field, message }] }`.

### 8. How do dates and timezones work?

Periods are calendar weeks (starting Sunday) and months, computed at **local midnight** in the server's timezone. The original weekly range started at the current time of day and silently dropped earlier Sunday transactions. MongoDB's `$month` defaults to UTC, so aggregations pass `timezone` explicitly to match. Otherwise an expense at 00:30 IST on the 1st would land in the previous month. The test suite runs under both `TZ=Asia/Kolkata` and `TZ=UTC`.

**Limitation:** no per-user timezone yet. Production should set `TZ`.

### 9. How does the AI assistant access data safely?

- The API key exists only on the server. The browser calls `/api/ai/chat` with its own JWT.
- A provider interface (`services/ai/index.js`) exposes one `chat()` method. Gemini and Claude adapters translate it to each SDK and map their errors to a common `AIProviderError`, so the controller has no SDK code. Switching providers is a `.env` change.
- The server builds a summary of **that user's** data only: 12 months of totals per month and category (in exact paise), current budget status, and the 60 most recent rows. That is data minimisation, which matters because Gemini's free tier may use prompts for training. It's sent with a system prompt that makes the assistant read-only, so it cannot change data.
- Chat history from the client is sanitised: roles restricted, lengths capped, last 20 messages only. Requests are rate limited (30 per hour).
- With no key configured, it returns 503 "not configured". It never fakes a reply. Tests inject a fake provider and assert that another user's rows never appear in the prompt.

**Next steps** (roadmap): tool calling against deterministic analytics functions, so the model asks for exact figures instead of reading summaries, and labelling answers as fact, estimate or advice.

### 10. What did you find in the audit, and how did you prioritise?

Security and data integrity came first, then correctness, then features:

1. A broken object-level authorization bug (anyone could delete anyone's records).
2. A hardcoded JWT secret.
3. A shared export file on disk.
4. Login broken without "Remember me".
5. Fake metrics on the dashboard.

Each fix came with a test that fails on the old behaviour. Then budgets, the highest-value new feature. The full list is in [ROADMAP.md](ROADMAP.md).

### 11. How is it tested?

109 backend tests (92% line coverage) with Vitest, Supertest and mongodb-memory-server:

- unit tests for money and date logic,
- API tests for every route group,
- cross-user isolation tests,
- validation and injection tests,
- a concurrency test.

Tests never touch a real database: `config/env.js` refuses to run tests against a remote cluster. CI runs the backend tests, frontend lint and build, and a Docker image build on every push. `npm run test:coverage` produces a coverage report (92% lines, 89% statements, 76% branches). I mutation-checked the isolation tests by putting the old insecure delete back and watching them fail.

**Gaps:** no frontend component or e2e tests yet. They are on the roadmap.

### 12. What are the performance considerations?

- Compound indexes `{userId, date}` and `{userId, category, date}` match the actual query shapes (always filtered by user, usually by date range).
- Budget progress uses database aggregation, with one query per period instead of one per budget.
- gzip compression and request body limits.

- Route-level code splitting with `React.lazy`; the Excel library is imported only when someone exports.

**Known bottleneck:** the frontend downloads the full transaction history once and filters in the browser. That is fine for one person's data; for very large histories the fix is paginated APIs plus server-side aggregation.

### 13. How is the frontend structured?

- **Design system** in [components/ui](../frontend/src/components/ui/): semantic colour tokens defined once in `index.css` (light values, then a `.dark` override), plus Button, Card, Field, Dialog, Menu, Segmented, StatCard and chart helpers. Pages never pick raw colours, which is why dark mode costs nothing per page.
- **One data provider** ([FinanceContext.jsx](../frontend/src/context/FinanceContext.jsx)) loads transactions and accounts and exposes add, update, delete and bulk delete. Every page reads the same list, so totals agree everywhere. Stale responses are discarded with a request counter.
- **Pure finance helpers** ([lib/finance.js](../frontend/src/lib/finance.js)) do date ranges, previous-period comparisons (this month is compared with the *same days* of last month), cash-flow buckets and category splits, all summed in integer paise.
- **Filters live in the URL** ([useTransactionFilters.js](../frontend/src/components/transactions/useTransactionFilters.js)), so a filtered view survives reload, back/forward and can be shared.
- **Accessibility:** native `<dialog>` for focus trapping, Escape and focus return; keyboard-operable menus and segmented controls; `aria-sort` on sortable columns; visible focus rings; a skip link.
- **Resilience:** a route-level error boundary keeps one broken page from blanking the app; loading skeletons, empty states and retryable errors on every data card.
