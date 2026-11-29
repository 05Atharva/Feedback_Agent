# Decisions

Choices made where the spec was silent.

## Server

- **Express 5**, `node:sqlite` `DatabaseSync`, no ORM. Repositories hold all SQL and use bound parameters only; `PRAGMA foreign_keys = ON` on every connection.
- **Native TypeScript execution.** Source imports use `.ts` extensions; `tsc` rewrites them to `.js` for `dist/` (`rewriteRelativeImportExtensions`). Because Node 24 strips types natively, `npm run dev` (`node --watch src/index.ts`) and `npm run seed` (`node src/seed.ts`) need no extra runner. The code avoids non-erasable syntax (enums, parameter properties).
- **Vitest 3** on the server: Vitest 2 cannot load `node:sqlite` (Vite strips the `node:` prefix of a builtin it does not know). The client may use a different Vitest major.
- **Schema** is created with `CREATE TABLE IF NOT EXISTS` whenever the DB is opened; nothing is ever seeded automatically. Category uniqueness uses a stored lower-cased `name_key` with a unique index on `(type, name_key)`, so it is Unicode-aware and also the sort key (case-insensitive name order).
- **Search (`q`)** lower-cases with a registered JS function (`js_lower`) and uses `instr`, so `%` and `_` are literal characters and non-ASCII case folding works.
- **Strict JSON typing.** `amountCents: "100"` is a 400. Query-string integers must be plain base-10 digit strings.
- **Empty query values** (`?type=`) are treated as absent. A repeated query parameter (`?type=a&type=b`) is a 400.
- **Extra query validation:** `minAmount > maxAmount` is a 400 (like `from > to`); `minAmount`/`maxAmount` accept 0 or more; `page` has a very large sanity cap.
- **PATCH with an empty body** (`{}`) on categories and transactions is a no-op returning the current record; `PATCH /api/budgets/:id` requires `limitCents` (400 otherwise) and ignores other fields.
- **Category PATCH `type`** equal to the current type is accepted; any other value (or invalid value) is a 400 on field `type`.
- **Transaction `notes`** are stored as given (not trimmed); `""` stays `""`. `description` and category `name` are trimmed.
- **Order of checks:** for `PATCH`/`DELETE`/`GET` by id, a missing or non-numeric id is a 404 before the body is validated.
- **CATEGORY_IN_USE** message states how many transactions/budgets use the category.
- **CSV:** `text/csv; charset=utf-8`, `Content-Disposition: attachment; filename=transactions.csv`, LF line endings with a trailing newline (quoting follows RFC 4180: fields with comma, double quote, CR or LF are quoted, quotes doubled). The export uses the list filters and sort, with no pagination.
- **Rounding:** `percentUsed = round(spent * 100 / limit, 1 decimal)`, half up, computed with integer arithmetic before the final division.
- **Trend/summary** use string date comparison on `YYYY-MM-DD` (`>= YYYY-MM-01` and `<= YYYY-MM-31`).
- **Body parser errors** (malformed JSON, body over 100 kB, bad charset) all map to 400 `VALIDATION_ERROR` with a `body` detail. Unexpected errors are logged to stderr and returned as `INTERNAL_ERROR` without internals.
- **Static serving:** `server/../client/dist` is resolved from the server's own location. The SPA fallback answers any non-`/api` GET with `index.html`; if the client has not been built it returns a short plain-text 404 instead of crashing.
- **Seed:** clears all rows (and id counters) and inserts demo data using a fixed PRNG seed, relative to "today" (local time). Current-month budgets are derived from that month's actual spend so there is always a mix of under and over budget. No future-dated transactions.

## Client

Summary; details in [`client/DECISIONS.client.md`](client/DECISIONS.client.md).

- Tailwind 3 + PostCSS, Recharts 2, system font stack, no network calls besides `/api`.
- Navigation is always visible (sidebar on desktop, icon tabs on mobile). Forms open in a portal modal (`role="dialog"`) and the app shell is `inert` while it is open.
- Transactions are a single list of grid rows, re-flowed on narrow screens. Search is debounced; From after To shows a field error instead of requesting.
- The dashboard loads summary, 6-month trend and budgets together and shows one empty state only when all are empty.
- CSV export downloads `/api/transactions/export.csv` with the current filters (no paging).
- Server field errors (`details[].field`) map to form fields; CONFLICT maps to Name (category) or Category (budget).
- Budgets: create offers only expense categories without a budget that month; edit changes the limit only. The month picker is `<input type="month">` with previous/next buttons.
