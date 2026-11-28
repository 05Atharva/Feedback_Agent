# Ledgerly — Personal Finance & Expense Tracker

**Spec version:** 1.0 (frozen; do not edit after pre-registration)

This is the single source of truth for both POCs. Every builder, the feedback agent and the
judge read this same document. If something is not specified here, the builder chooses and
documents the choice in `app/DECISIONS.md`.

---

## 1. Product summary

A single-user web app for tracking income and expenses. The user manages **categories**,
records **transactions**, sets **monthly budgets** per expense category, and sees a
**dashboard** with monthly totals, spending by category, budget progress and a 6-month trend.
There is no authentication.

## 2. Mandatory stack and layout

| Concern | Requirement |
|---|---|
| Language | TypeScript everywhere (`strict: true`) |
| Runtime | Node.js 24 |
| Backend | Express 4 or 5, REST/JSON |
| Database | SQLite through Node's built-in `node:sqlite` (`DatabaseSync`). No native addons. Query builder/ORM optional. |
| Frontend | React 18+ with Vite, Tailwind CSS, React Router |
| Charts | Any library (e.g. Recharts) |
| Tests | Vitest for unit/integration tests (server and client). Supertest and Testing Library allowed. |

Directory layout (inside the run's `app/` folder):

```
app/
  package.json        # npm workspaces: ["server", "client"]
  README.md           # how to install, run, test
  DECISIONS.md        # choices made where the spec was silent
  server/             # Express API
  client/             # React SPA
```

### 2.1 Required npm scripts (run from `app/`)

| Script | Must do |
|---|---|
| `npm install` | Installs everything (workspaces). |
| `npm run build` | Builds server (if compiled) and client. Must exit 0. |
| `npm start` | Serves **both** the API under `/api` and the built SPA on the same origin, on `PORT` (default `4000`). Unknown non-`/api` paths return the SPA's `index.html` (client-side routing). |
| `npm run dev` | Developer mode (any setup). |
| `npm test` | Runs all builder-written tests once (no watch). Exit code reflects pass/fail. |
| `npm run test:coverage` | Same as `npm test` with coverage; must write Istanbul `json-summary` files to `server/coverage/coverage-summary.json` and `client/coverage/coverage-summary.json`. |
| `npm run typecheck` | `tsc --noEmit` for server and client. |
| `npm run lint` | The project's own linter. |
| `npm run seed` | Inserts realistic demo data (≥ 8 categories, ≥ 60 transactions across the last 6 months, ≥ 3 budgets for the current month). |

### 2.2 Runtime environment variables

| Variable | Meaning |
|---|---|
| `PORT` | HTTP port, default `4000`. |
| `DB_PATH` | Path to the SQLite file, default `./data/ledgerly.db` (relative to `server/`). If the file does not exist it is created with the schema and **no data** (never auto-seed). |

## 3. Domain model

All monetary values are **integers in minor units (cents)**. All ids are positive integers.
Timestamps are ISO-8601 UTC strings. Dates are `YYYY-MM-DD`; months are `YYYY-MM`.

### Category
| Field | Type | Rules |
|---|---|---|
| `id` | int | server-generated |
| `name` | string | required, trimmed, 1–40 chars, unique **case-insensitively within the same `type`** |
| `type` | `"expense"` \| `"income"` | required, **immutable after creation** |
| `color` | string | required, `#RRGGBB` hex (case-insensitive input, stored and returned lower-case) |
| `createdAt`, `updatedAt` | string | server-generated |

### Transaction
| Field | Type | Rules |
|---|---|---|
| `id` | int | server-generated |
| `type` | `"expense"` \| `"income"` | required |
| `amountCents` | int | required, integer, `1 ≤ amountCents ≤ 100000000` |
| `categoryId` | int | required, must exist, and the category's `type` must equal the transaction's `type` |
| `date` | string | required, valid calendar date `YYYY-MM-DD` |
| `description` | string | required, trimmed, 1–120 chars |
| `notes` | string \| null | optional, ≤ 500 chars, default `null` |
| `createdAt`, `updatedAt` | string | server-generated |

### Budget
| Field | Type | Rules |
|---|---|---|
| `id` | int | server-generated |
| `categoryId` | int | required, must exist and be an **expense** category |
| `month` | string | required, `YYYY-MM` (month 01–12) |
| `limitCents` | int | required, integer, `1 ≤ limitCents ≤ 100000000` |
| `createdAt`, `updatedAt` | string | server-generated |

Unique on (`categoryId`, `month`).

## 4. REST API contract

Base path `/api`. Requests and responses are JSON (`Content-Type: application/json`) unless
stated. Unknown body fields are ignored. All list endpoints return arrays in a stable order.

### 4.1 Error format (all non-2xx responses)

```json
{ "error": { "code": "VALIDATION_ERROR", "message": "Human readable", "details": [ { "field": "amountCents", "message": "must be a positive integer" } ] } }
```

| Status | `code` | When |
|---|---|---|
| 400 | `VALIDATION_ERROR` | Body or query fails validation. `details` lists each invalid field (non-empty). Malformed JSON is also a 400 `VALIDATION_ERROR`. |
| 404 | `NOT_FOUND` | Resource id does not exist (including non-numeric ids). Unknown `/api/*` routes also 404 with this format. |
| 409 | `CONFLICT` | Uniqueness violation (duplicate category name in type, duplicate budget for category+month). |
| 409 | `CATEGORY_IN_USE` | Deleting a category referenced by any transaction or budget. |
| 500 | `INTERNAL_ERROR` | Unexpected errors. Never leak stack traces. |

`details` is required for 400 and optional otherwise.

### 4.2 Health
- `GET /api/health` → `200 {"status":"ok"}`

### 4.3 Categories
- `GET /api/categories?type=expense|income` → `200 Category[]`, sorted by `name` ascending (case-insensitive). `type` optional; invalid `type` → 400.
- `POST /api/categories` body `{name, type, color}` → `201 Category`
- `GET /api/categories/:id` → `200 Category` | 404
- `PATCH /api/categories/:id` body any of `{name, color}` → `200 Category`. Sending `type` with a value different from the current one → 400 (`details` field `type`). Same uniqueness rule as create → 409.
- `DELETE /api/categories/:id` → `204` (no body) | 404 | `409 CATEGORY_IN_USE`

### 4.4 Transactions
- `GET /api/transactions` → `200 { "data": Transaction[], "page": int, "pageSize": int, "total": int }`

  | Query | Meaning |
  |---|---|
  | `type` | `expense` \| `income` |
  | `categoryId` | int |
  | `from`, `to` | `YYYY-MM-DD`, inclusive bounds on `date` |
  | `q` | case-insensitive substring match on `description` **or** `notes` |
  | `minAmount`, `maxAmount` | inclusive bounds on `amountCents` |
  | `sort` | `date` \| `-date` \| `amount` \| `-amount`; default `-date`. Ties broken by `id` descending. |
  | `page` | int ≥ 1, default 1 |
  | `pageSize` | int 1–100, default 20 |

  Invalid query values (bad date, unknown sort, `pageSize=0`, `from > to`, etc.) → 400. `total` is the count of all matches ignoring pagination. A page beyond the end returns `data: []` with correct `total`.
- `POST /api/transactions` body `{type, amountCents, categoryId, date, description, notes?}` → `201 Transaction`. Type mismatch with category → 400 (`details` field `categoryId`). Non-existent `categoryId` → 400 (`details` field `categoryId`).
- `GET /api/transactions/:id` → `200 Transaction` | 404
- `PATCH /api/transactions/:id` body any subset of writable fields → `200 Transaction`. Validation applies to the **resulting** record (e.g. changing `type` without a matching `categoryId` → 400).
- `DELETE /api/transactions/:id` → `204` | 404
- `GET /api/transactions/export.csv` (same filters as list, no pagination, same sort) → `200`, `Content-Type: text/csv`, header row exactly:
  `id,date,type,category,description,amount,notes`
  where `category` is the category name and `amount` is a decimal string with 2 places (e.g. `12.50`). Fields containing commas, quotes or newlines are RFC 4180 quoted.

### 4.5 Budgets
- `GET /api/budgets?month=YYYY-MM` → `200 BudgetWithProgress[]` sorted by category name. `month` required; missing/invalid → 400.
  `BudgetWithProgress` = Budget + `{ "categoryName": string, "categoryColor": string, "spentCents": int, "remainingCents": int, "percentUsed": number }`
  where `spentCents` = sum of expense transactions in that category whose `date` falls in `month`, `remainingCents = limitCents - spentCents` (may be negative), `percentUsed = round(spentCents / limitCents * 100, 1 decimal)`.
- `POST /api/budgets` body `{categoryId, month, limitCents}` → `201 Budget`. Income category → 400 (`details` field `categoryId`). Duplicate → `409 CONFLICT`.
- `PATCH /api/budgets/:id` body `{limitCents}` → `200 Budget`
- `DELETE /api/budgets/:id` → `204` | 404

### 4.6 Summary
- `GET /api/summary?month=YYYY-MM` (required) →
  ```json
  {
    "month": "2026-03",
    "incomeCents": 500000, "expenseCents": 123450, "netCents": 376550,
    "byCategory": [ { "categoryId": 3, "name": "Groceries", "color": "#22c55e", "totalCents": 60000 } ],
    "budgets":    [ { "budgetId": 1, "categoryId": 3, "limitCents": 80000, "spentCents": 60000, "percentUsed": 75.0 } ]
  }
  ```
  `byCategory` contains **expense** categories with spending > 0 that month, sorted by `totalCents` descending then name. `budgets` mirrors `GET /api/budgets?month=` (same order).
- `GET /api/summary/trend?end=YYYY-MM&months=N` → `200 [{ "month": "YYYY-MM", "incomeCents": int, "expenseCents": int }]` — exactly `N` consecutive months ending at `end`, oldest first, zero-filled. `N` is 1–24, default 6; `end` required.

## 5. UI requirements

Visual quality matters: it is scored by a blind judge. Aim for a clean, modern, consistent
design with good spacing and typography, and a layout that works from 375 px (mobile) to
1440 px (desktop).

### 5.1 Pages and routes

| Route | Page |
|---|---|
| `/` | Dashboard |
| `/transactions` | Transactions list + create/edit/delete |
| `/categories` | Categories list + create/edit/delete |
| `/budgets` | Budgets for a selected month + create/edit/delete |

A persistent navigation (sidebar or top bar; collapsible on mobile is fine) links to all four.

### 5.2 Dashboard
- Month selector (defaults to the current month).
- Cards: total income, total expenses, net for the month (formatted as currency, see 5.6).
- Spending-by-category chart (pie/donut or bar) with a legend using category colors.
- Budget progress list: each budget as a progress bar; over-budget shown in a distinct warning style.
- 6-month income vs expense trend chart ending at the selected month.
- Helpful empty state when there is no data.

### 5.3 Transactions
- Table/list showing date, description, category (with color dot), type and amount. Expenses and income visually distinguished.
- Filters: text search, type, category, date range. Sort control. Pagination (page size 20).
- "Add transaction" opens a form (modal or panel). Edit uses the same form pre-filled. Delete asks for confirmation.
- Category dropdown only offers categories matching the selected type.
- "Export CSV" downloads the current filtered list.

### 5.4 Categories
- List grouped or filterable by type, with color swatch.
- Create/edit form with name, type (disabled when editing) and color picker.
- Deleting a category in use shows the server's error message to the user (not a silent failure).

### 5.5 Budgets
- Month selector (defaults to current month). List of budgets with limit, spent, remaining and a progress bar.
- Create form: expense category + limit. Edit limit. Delete with confirmation.

### 5.6 Formatting and behaviour
- Amounts are entered by the user as decimals (e.g. `12.50`) and converted to cents. Displayed as `$1,234.50` (en-US, USD).
- Every async action shows a loading state; every failure shows a visible, human-readable error; successful create/update/delete gives visible confirmation (toast or inline).
- Client-side validation mirrors server rules and shows field-level errors next to the field.

### 5.7 Testability and accessibility contract (required)

Automated acceptance tests will drive the UI. The following are **mandatory**:

1. Every form field has a visible `<label>` associated with its input (so it is reachable by its label text). Required label texts:
   - Transaction form: `Type`, `Amount`, `Category`, `Date`, `Description`, `Notes`
   - Category form: `Name`, `Type`, `Color`
   - Budget form: `Category`, `Limit`
2. Buttons use these exact visible texts: `Add transaction`, `Add category`, `Add budget`, `Save`, `Cancel`, `Delete`, `Confirm`, `Export CSV`.
   (An edit control may be an icon button but must have `aria-label="Edit"`; a row delete control may be an icon button with `aria-label="Delete"`. The confirmation dialog's confirm button reads `Confirm`.)
3. `data-testid` attributes:

| `data-testid` | Element |
|---|---|
| `nav` | the main navigation container |
| `transaction-row` | each transaction row |
| `category-row` | each category row |
| `budget-row` | each budget row |
| `summary-income` | dashboard income amount (text = formatted currency) |
| `summary-expense` | dashboard expense amount |
| `summary-net` | dashboard net amount |
| `month-select` | the month selector on Dashboard and Budgets (an `<input type="month">` or a control whose value is `YYYY-MM`) |
| `search-input` | transactions text search |
| `filter-type` | transactions type filter (`<select>` with values `""`, `expense`, `income`) |
| `pagination-next` / `pagination-prev` | pagination buttons |
| `toast` | success/error notification container (must contain the message text) |
| `form-error` | each field-level validation message |
| `empty-state` | empty-state message on any list/dashboard |

4. Navigation links have accessible names `Dashboard`, `Transactions`, `Categories`, `Budgets`.
5. Interactive elements are keyboard reachable; images/icons that convey meaning have text alternatives; color contrast meets WCAG AA.

## 6. Non-functional requirements
- Input validation on the server for every endpoint (never trust the client).
- Parameterised SQL only.
- Foreign keys enforced.
- Clean separation: routes/controllers, validation, data access on the server; components, hooks/API client on the client.
- No secrets, no telemetry, no external network calls at runtime.
- Builder-written tests: meaningful server tests for every endpoint and core client components.
- `README.md` explains setup, scripts and architecture briefly.

## 7. Out of scope
Authentication, multi-currency, recurring transactions, file attachments, i18n, deployment.
