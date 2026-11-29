# Decisions

Choices made where the spec was silent.

## Server

- **Express 4** with synchronous `node:sqlite` handlers; thrown errors reach the error middleware.
- **Ordering**: categories and budgets sort by lower-cased name, ties by id ascending. Transaction ties are by id descending (per spec). `summary.byCategory` sorts by total descending, then lower-cased name, then id.
- **Case-insensitive uniqueness** is checked in code using JavaScript `toLowerCase()` (so non-ASCII names such as "Eclair" variants also conflict); a `COLLATE NOCASE` unique index is a safety net. Name sorting uses the same lower-casing, not locale collation.
- **Empty PATCH body** (`{}`) on categories and transactions is a valid no-op returning 200 with the unchanged record (and unchanged `updatedAt` for categories). Budget PATCH requires `limitCents`.
- **PATCH validation order**: unknown id returns 404 before the body is validated.
- **PATCH transaction** merges the provided fields onto the stored record and validates the result; a type/category mismatch or missing category is reported under field `categoryId`.
- **PATCH category** `type` equal to the current value is accepted, any other value (or an invalid one) is 400 with field `type`.
- **`null` handling**: `notes: null` is accepted on create and PATCH; `null` for any other writable field is a validation error (reported as "is required" on create, "must not be null" on PATCH).
- **Notes** are stored exactly as sent (not trimmed); length limit 500. Description and category name are trimmed.
- **Integers**: `amountCents`, `limitCents`, `categoryId` must be JSON numbers that are integers; numeric strings are rejected.
- **Query strings**: an empty value (`?type=`) is treated as "not provided" for optional parameters; a required one (`month`, `end`) then fails as missing. Repeated parameters (`?type=a&type=b`) are 400. `minAmount > maxAmount` is 400 (like `from > to`, reported on the lower-bound field). `minAmount`/`maxAmount` accept 0.
- **`q` search** uses SQLite `LIKE` with `%`, `_` and `\` escaped, so it is a literal substring match; case-insensitivity covers all Unicode letters via a `js_lower` SQL function (JS `toLowerCase()`) registered on every connection in `openDatabase`.
- **Pagination**: a page past the end returns `data: []` with the correct `total`; page numbers too large to compute an offset do the same.
- **CSV**: CRLF line endings (RFC 4180) between records, no trailing newline (newlines inside quoted fields are kept as sent), UTF-8, `Content-Type: text/csv; charset=utf-8`, `Content-Disposition: attachment; filename="transactions.csv"`. Null notes are empty fields. `page`/`pageSize` are ignored for export.
- **Month bounds** use string comparison on `YYYY-MM-DD` (`>= month-01 AND <= month-31`), which is correct because only real calendar dates are stored.
- **Error bodies**: malformed percent-encoding in a path (e.g. `/api/categories/%zz`) is 404 NOT_FOUND; any other 4xx raised by Express/middleware maps to the envelope (400 VALIDATION_ERROR) and never 500; oversized request bodies (over 100 kb) and malformed JSON are 400 `VALIDATION_ERROR`; non-object JSON bodies (arrays) are 400 with field `body`. Unsupported methods on known paths (e.g. `PUT /api/categories/1`) fall through to the 404 JSON error.
- **Category in use** message states how many transactions/budgets reference it.
- **DB_PATH** relative values resolve against the working directory; the default is `server/data/ledgerly.db`. `:memory:` is accepted. WAL is not enabled.
- **Seed** replaces all existing data (clear and reinsert) and is deterministic for a given day; it is a standalone script, never run by the server.
- **Dependencies**: `concurrently` (root) for `npm run dev`; `tsx` for dev/seed without a prior build.

## Client

- Navigation is one `nav` element: full-height left sidebar on desktop; on mobile a sticky top bar (brand + four tabs), always visible with no collapse toggle, so links stay reachable at 375px and appear at the top of full-page captures.
- Transactions render as a single table; on small screens rows become card-style grids (same `transaction-row` elements).
- Filter controls are labelled "Show" (type), "Group" (category), "Sort by", "From", "To", "Search". No labelled control outside an open form contains Type/Amount/Category/Date/Description/Notes/Name/Color/Limit, because Playwright getByLabel is a substring match. While a modal is open every other body child is `inert` + `aria-hidden`.
- Modal titles read "New transaction/category/budget" and "Edit ..." so the exact button texts "Add ..." are unique on the page.
- Empty-state CTAs are omitted (header buttons only) to avoid duplicate "Add ..." buttons.
- Server errors without a mappable field (CATEGORY_IN_USE, 500) are shown as a toast; 400 details map to field errors; 409 CONFLICT is shown both as a toast and as a field error (Name for categories, Category for budgets).
- Toasts render in a body-level portal at bottom-right (bottom-center on mobile; top on mobile while a modal is open so they never cover its buttons).
- Recharts is lazy-loaded (React.lazy + Suspense) so the main bundle stays under 500 kB; pages stay eagerly loaded to avoid blank first paint.
- Export CSV fetches the blob with the current filters (no paging) and triggers a download, so failures can show a toast.
- Budget category list is not pre-filtered for existing budgets; the server's 409 is shown instead.
- Money: Tailwind v3, Recharts, system font stack; colors chosen for WCAG AA text contrast.
