# Decisions

## Server

Choices where the spec was silent.

- Express 4 with ESM TypeScript (`NodeNext`); tests via Vitest + Supertest; dev runner `tsx`.
- Budget responses on `GET /api/budgets` and `/api/summary` use the string range `YYYY-MM-01`..`YYYY-MM-31` on the ISO `date` column, which is exact because dates are validated and stored as `YYYY-MM-DD`.
- `DB_PATH` set explicitly is resolved relative to the current working directory (`:memory:` allowed); only the default is relative to `server/`.
- Empty query values (`?type=`, `?q=`, `?from=`) on list endpoints are treated as "not provided"; any other invalid value is a 400. Repeated query keys (`?type=a&type=b`) are a 400.
- `minAmount`/`maxAmount` must be non-negative integers; `minAmount > maxAmount` is a 400 (like `from > to`, reported on field `from` / `minAmount`).
- `categoryId` in a transaction list filter that does not exist simply matches nothing (200, empty).
- Transaction `notes` are trimmed; an empty or whitespace-only string is stored as `null`. Length limit (500) is checked before trimming. `description` and category `name` are trimmed before length checks.
- PATCH with an empty body `{}` is a valid no-op (200, record returned). On `PATCH /api/budgets/:id` `limitCents` is required; other fields (e.g. `month`, `categoryId`) are ignored.
- PATCH/DELETE on a missing id returns 404 before the body is validated.
- PATCH category with `type` equal to the current type is accepted; any other value (including invalid ones) is a 400 on field `type`.
- Category uniqueness is checked in application code with Unicode-aware lower-casing (SQLite `lower()` is ASCII-only); a unique index on `(type, lower(name))` backs it up.
- Request bodies are limited to 100 kB; larger or malformed JSON, and non-object JSON bodies, are 400 `VALIDATION_ERROR` with a `body` detail.
- CSV export uses `\n` line endings with a trailing newline, UTF-8, and `Content-Disposition: attachment; filename="transactions.csv"`. Export ignores `page`/`pageSize`. No formula-injection escaping is applied.
- `percentUsed` is `Math.round(spent / limit * 1000) / 10` and may exceed 100.
- Non-`/api` requests that are not GET/HEAD, or any request when `client/dist/index.html` is missing, return a 404 `NOT_FOUND` JSON error. Missing files under static paths (e.g. `/assets/x.js`) fall back to `index.html` like any other GET.
- Seeding: skipped when any category exists; `SEED_RESET=1` (or `--reset` when run directly) wipes and reinserts. Seed data is deterministic (fixed PRNG seed) and relative to the current date.
- Unhandled errors are logged to stderr (with stack) on the server and returned as a generic 500 body.
- Duplicate-category 409 messages read "An expense category named ..." / "An income category named ..." (both types take "An").

## Client

Full list: [client/DECISIONS.md](./client/DECISIONS.md). Summary:

- Tailwind CSS v4 via `@tailwindcss/vite`; system font stack, no external fonts or network calls.
- Fixed sidebar on desktop, compact top bar with four icon tabs on mobile (no hamburger).
- Transactions are a CSS-grid list (`data-testid="transaction-row"`) that reflows into cards on mobile.
- Filter labels ("Income / expense", "Categories", "From", "To") avoid colliding with form labels `Type`, `Category`, `Date`.
- Search is debounced 300 ms; any filter/sort change resets to page 1; page size fixed at 20.
- CSV export is a plain link to `/api/transactions/export.csv` with the current filters and sort.
- Transaction form: Type select defaults to Expense; changing it clears an incompatible category.
- Budget form: category disabled when editing; month comes from the page's month selector; duplicate (409) shown in a toast.
- Deleting a category closes the confirmation either way; `CATEGORY_IN_USE` shows the server message in a toast.
- Dashboard empty state only when month, 6-month trend and budgets are all empty; cards still show `$0.00`.
- Over budget (spent > limit) is red with an "Over budget" label and exceeded amount; 85%+ is amber.
- Native `<input type="color">` for colours; toasts auto-dismiss after 6 s (max four kept).
- HTML `maxLength` on text inputs is above the server limit so over-long input yields a visible validation message.
