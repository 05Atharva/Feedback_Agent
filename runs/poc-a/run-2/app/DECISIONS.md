# Decisions

Choices made where `spec/APP_SPEC.md` was silent.

## Server

- **Seed behaviour:** `npm run seed` skips (with a message) if any category, transaction or budget exists; `npm run seed -- --reset` deletes everything first. Seed data is deterministic (fixed PRNG) and dated relative to today (UTC); dates in the current month are clamped to today so none are in the future. Tests and coverage exclude only `index.ts` and `seed.ts` (thin process wrappers); the seed logic in `seedData.ts` is tested.
- **`DB_PATH`:** unset/blank -> `server/data/ledgerly.db` (relative to the server package). An explicit relative path is resolved against the cwd. `:memory:` is accepted (used by tests).
- **Error `details` shape:** array of `{ field, message }`. Body-level problems (malformed JSON, non-object body, oversized body) use field `body`. Query problems use the query parameter name. `message` on the top-level error is "Validation failed" or "Invalid query parameters" except for malformed JSON.
- **Malformed/oversized JSON bodies:** 400 `VALIDATION_ERROR`. Bodies over Express's default 100 kB limit also map to 400 (the spec has no 413). A JSON body that is not an object (array, string, number) is 400 with field `body`. A missing body on POST/PATCH is treated as `{}` and fails field validation.
- **Empty query values:** `?type=`, `?page=` etc. are treated as absent. Repeated query parameters (`?type=a&type=b`) are 400.
- **Query integers:** plain digits only (`1.5`, `-1`, `1e2` rejected). `minAmount`/`maxAmount` may be 0; `min > max` is 400 (field `minAmount`); `from > to` is 400 (field `from`). `page` has no upper bound (a page beyond the end returns `data: []`).
- **Path ids:** must match `/^[1-9]\d*$/`; anything else (`abc`, `0`, `-1`, `1.5`) is 404 `NOT_FOUND`. PATCH/DELETE check existence (404) before body validation.
- **Unknown routes:** every method on an unknown `/api/*` path is 404 `NOT_FOUND` JSON (including wrong method on a known path). Non-API non-GET/HEAD requests never fall back to the SPA (plain 404); when `client/dist` is missing, non-API paths are a plain-text 404.
- **Category names:** trimmed, compared case-insensitively with JS `toLowerCase()` (Unicode aware) within a type; a unique index on `(type, lower(name))` is a backstop. Renaming a category to a differently-cased version of its own name is allowed. Category sort is by lower-cased name, then id. `type` immutability is also enforced by a database trigger.
- **Category PATCH:** an empty body is accepted and returns the category unchanged (updatedAt is bumped). `type` equal to the current value is ignored; any other value (including an invalid one) is 400 with field `type`.
- **Transactions:** `notes` is trimmed; an empty or whitespace-only string is stored as `null`; the 500-char limit applies after trimming. PATCH merges the body over the current record and validates the whole result, so changing `type` alone fails with field `categoryId`. `notes: null` clears notes.
- **Transaction search (`q`):** `instr(lower(description), lower(q))` or the same on notes, so `%` and `_` match literally. SQLite `lower` is ASCII-only, so case-insensitivity for non-ASCII letters is not guaranteed.
- **Transaction sorting:** `date`/`-date` order by date then `id` descending; `amount`/`-amount` by `amountCents` then `id` descending.
- **CSV export:** `Content-Type: text/csv; charset=utf-8`, `Content-Disposition: attachment; filename="transactions.csv"`, `\r\n` line endings including a trailing one, header-only when nothing matches, `notes` empty when null, no BOM. Amount is formatted with integer maths (`1250` -> `12.50`). Same filters and sort as the list endpoint; `page`/`pageSize` are ignored; invalid filters are 400.
- **Budgets:** `PATCH` requires `limitCents` (400 if missing); `categoryId` and `month` cannot be changed. `percentUsed` is `Math.round(spent / limit * 1000) / 10`. Spend counts only expense transactions of that category with `substr(date,1,7) = month`. Budget list order is category name (case-insensitive), then id.
- **Summary:** `byCategory` includes only expense categories with spending in the month, ordered by `totalCents` desc, then name, then id. `budgets` reuses the budget progress query (same order and `percentUsed`).
- **Trend:** `months` is plain digits 1-24 (default 6); `end` required.
- **Deleting categories:** blocked with `CATEGORY_IN_USE` if any transaction or budget references them. Foreign keys use `ON DELETE RESTRICT`.
- **Logging:** unexpected errors are logged with `console.error` on the server; responses are always the generic `INTERNAL_ERROR` body.
- **Timestamps:** `new Date().toISOString()` (UTC, millisecond precision).
- **Static files and SPA fallback:** files are served with `express.static` and `res.sendFile('index.html', { root })`, so the dotfile check applies only below `client/dist` (the repo path may contain dot-directories). Dotfiles inside dist are never served. Non-API GET/HEAD paths whose last segment contains a dot (e.g. `/assets/nope.js`, `/favicon.ico`) get a plain-text 404 `Not found`; every other path gets `index.html` (client-side routing). A last-resort error handler returns plain-text 404/400/500 so Express's default HTML error page and stack traces are never sent.

## Client

- Navigation is a single `<nav data-testid="nav">`: sidebar on desktop, fixed bottom tab bar on mobile (always visible, no collapse needed).
- Page headings equal the nav names (Dashboard, Transactions, Categories, Budgets). Modal titles are "New/Edit ..." so they never duplicate button texts.
- Transactions filter controls are labelled "Search", "Show" (type), "Group" (category), "From", "To", "Sort by" so form labels Type/Category/Date stay unambiguous.
- Only one toast is shown at a time (a new one replaces the previous); success 5s, error 8s.
- Save buttons keep their text while loading (spinner + disabled) so the accessible name stays "Save"/"Export CSV".
- Amount input accepts up to 2 decimals and optional thousands commas; converted to cents with string arithmetic.
- Category colour: native colour input plus hex text field and preset swatches.
- Budget create uses the selected month; all expense categories are offered, duplicates surface the server's 409 as a field error.
- Over budget = percentUsed/spent greater than limit; amber warning from 80%.
- Empty dashboard (no activity or budgets for the month) shows a single empty state; cards stay visible with $0.00.
- Server 400 `details` fields are mapped to form fields (amountCents -> Amount, limitCents -> Limit).
- Server errors that map to a field (409 CONFLICT on create/edit, or a 400 with `details`) are shown only as a field-level `form-error` under that field. Toasts are reserved for errors with no field mapping: 500s, network failures and CATEGORY_IN_USE on delete. Success toasts are unchanged.
- Transactions filters on mobile: `search-input` and `filter-type` are always visible. Below the `md` breakpoint, Category, From, To and Sort by sit in a collapsible "Filters" panel, collapsed by default, with a badge counting the active hidden filters (Sort counts as active when it is not "Newest first"). On desktop the panel is always shown, in a single row at `xl` and wider.
- Routes are code-split with `React.lazy` + `Suspense`. Vite `manualChunks` splits out `vendor` and `recharts`, so the build has no chunk-size warning.
- Progress-bar fill colours were darkened (emerald-700, amber-700) to meet 3:1 non-text contrast against the track. Focus rings come from a global `:focus-visible` style.
