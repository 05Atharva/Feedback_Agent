# Decisions

Choices made where the spec was silent.

## Server

- CommonJS TypeScript build (`tsc` to `server/dist`); `npm start` runs `node dist/index.js`. `dev` and `seed` use `tsx`.
- `node:sqlite` is loaded through `createRequire` so Vitest/Vite does not try to resolve the builtin.
- Express 5 with `express.json()` default 100 kb limit; an oversized body is a 400 `VALIDATION_ERROR`.
- Category name uniqueness is checked in application code (Unicode-aware lower-casing) and backed by a `COLLATE NOCASE` unique index.
- `PATCH /categories/:id` with an empty body is a 200 no-op. Sending `type` equal to the current type is accepted; a different or invalid value is a 400 on `type`.
- `PATCH /budgets/:id` requires `limitCents`; other fields (`categoryId`, `month`) are ignored.
- Transaction `notes` are stored as given (not trimmed); `null` or omitted means `null`. Empty strings are kept as empty strings.
- Transaction `categoryId` and money values must be JSON numbers; numeric strings are rejected.
- Transaction list query: `categoryId`, `minAmount`, `maxAmount` must be non-negative integers written in plain digits. `from > to` and `minAmount > maxAmount` are 400. Repeated query parameters (`type=a&type=b`) are 400. An empty `q` is ignored.
- Text search uses `LIKE` with `%`, `_` and `\` escaped, so wildcards are literal; case-insensitivity is ASCII-only (SQLite `LIKE`).
- `export.csv` ignores `page`/`pageSize`, uses `\n` line endings with a trailing newline, UTF-8, and sends `Content-Disposition: attachment; filename="transactions.csv"`.
- Budgets/summary `percentUsed` is `round(spent / limit * 100, 1)`; summary `budgets` reuses the budget listing, so order and values match.
- Dates and months must have a 4-digit year >= 0001; date validity includes leap years.
- When `client/dist/index.html` is missing, non-API GET requests return a 503 plain-text notice; non-GET requests outside `/api` return the JSON 404.
- `DB_PATH` given relative is resolved against the current working directory (npm workspace scripts run in `server/`, which matches the default). `PRAGMA journal_mode = WAL` is used for file databases.
- Seed is deterministic (fixed PRNG seed) and relative to the current date; it does nothing if data exists unless `--reset` is passed.

- Static serving uses `dotfiles: "allow"` and `sendFile("index.html", {root})`, so it works when the checkout path contains a dot-directory. A non-API GET whose path has a file extension (e.g. `/assets/missing.js`) that is not a real file returns a JSON 404 `NOT_FOUND`; extension-less paths get `index.html`. A `sendFile` failure becomes a 404, never a 500.

## Client

- Tailwind CSS 3 + PostCSS; Recharts for charts; React Router 6; system font stack (no external fonts).
- Navigation is a single `<nav data-testid="nav">`: left sidebar at md+, bottom tab bar on mobile (always visible, not collapsed, so links stay reachable).
- Transaction/category/budget forms open in a modal (focus trap, Escape closes). Delete uses a confirm dialog with Cancel/Confirm.
- Filter controls on Transactions use aria-labels ("Filter by type", etc.) so the form labels "Type"/"Category" stay unambiguous.
- Dashboard budget progress is fetched from GET /api/budgets?month= (it carries category names); summary.budgets is not used.
- Budget bar tones: <80% green, 80-100% amber, >100% red with "Over budget by $X" and a tinted row.
- Amount parsing is string-based (no float math); accepts "1,234.5" and a leading "$"; max 1,000,000.00.
- Budget form only offers expense categories without a budget in the selected month; category is disabled when editing.
- Export CSV fetches the export endpoint with the active filters and downloads it as a blob.
- Month input uses native `<input type="month">` plus previous/next buttons.
- Server field errors (details[].field) are mapped to form fields (amountCents -> Amount, limitCents -> Limit) and also toasted.
