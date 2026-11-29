# Ledgerly QA report (browser acceptance pass, detection only)

Date: 2026-11-29. Build: `npm run build` (exit 0). Servers: `npm start` on 4310 (seeded temp DB), 4311 (empty temp DB), 4312 (API probes). No files under `app/` were modified. All processes stopped afterwards.

Script: `runs/poc-b/run-1/qa/ui-smoke.mjs`. Run from the repository root:
`node runs/poc-b/run-1/qa/ui-smoke.mjs http://localhost:4310 http://localhost:4311`
(needs a freshly seeded DB on the first URL and an empty DB on the second; prints PASS/FAIL per check, exits non-zero on failure).

Result: 43 of 44 checks pass, 1 fails. API edge probes: 0 defects.

## Defects

### D1 (major, client): Category form "Color" label is not associated with the color input
- Spec: 5.7.1 (Category form labels `Name`, `Type`, `Color` must reach their inputs), 5.7.5.
- Reproduce: open `/categories`, click `Add category`, then `page.getByLabel('Color')`. It resolves to 0 elements. An acceptance test cannot set the color through its label.
- Expected: `getByLabel('Color')` resolves to the `<input type="color">`.
- Actual: `Field` (`client/src/components/Field.tsx`) clones the `id` onto its only child. In `CategoryForm.tsx` that child is the wrapper `<div class="flex items-center gap-3">`. So the label's `for` points at the div (`id=":r4:"`), and the `<input type="color">` has no id, no `aria-label` and no label. The color picker is also unnamed for screen readers.
- Fix hint: put the id on the input, e.g. render the input directly inside `Field`, or give `Field` an explicit `id` prop. The same applies to any other control wrapped in a div.
- Owner: client (frontend-dev).
- The remaining category checks in the script use `input[type=color]` directly so they still run.

## Passed checks (43)

Nav and routing
- nav container with links Dashboard/Transactions/Categories/Budgets; each navigates (exact accessible names)
- SPA fallback: deep link `/transactions` served

Dashboard
- `month-select` is `input[type=month]`, defaults to the current month
- `summary-income/expense/net` match `$x,xxx.xx` and equal `/api/summary` values
- changing the month updates the cards (matches API for the previous month)
- not an empty state with seeded data (charts and 5 progress bars render; over-budget Groceries is flagged "Over budget")

Transactions
- 20 rows on page 1
- `pagination-next`/`prev` work; prev disabled on page 1, next disabled on the last page, last page row count correct
- `search-input` filters (debounced) to the API count
- `filter-type` is a `<select>` with values `""`, `expense`, `income` and filters rows
- `Add transaction` opens a form; `getByLabel` finds Type/Amount/Category/Date/Description/Notes exactly once page-wide
- Category options match the selected type (both types, equal to the API's categories)
- empty submit shows at least 3 `form-error`s
- 121-char description rejected client-side
- `Cancel` closes the dialog
- valid create (amount `12.50`) shows a toast; row appears with `$12.50`; stored as 1250 cents
- Edit pre-fills amount, description, date and notes; `Save` updates; row shows `$1,234.50`
- `Export CSV` triggers a download; first line is `id,date,type,category,description,amount,notes`; the notes field is RFC 4180 quoted; only filtered rows are exported
- Delete then `Cancel` keeps the row; Delete then `Confirm` removes it with a toast; empty-state then shown

Categories
- `category-row`s match the API count; swatches have a background color
- (create via form, name/type labels) works
- empty name and 41-char name show field errors (client validation)
- duplicate name differing only by case shows a visible server error (toast), dialog stays open
- same name in the other type is allowed
- edit: Type is disabled, Name pre-filled, rename saves
- deleting an in-use category shows the server's CATEGORY_IN_USE message in `toast`; row stays
- deleting an unused category works with a toast
- color `#AABBCC` is stored lower-case (`#aabbcc`)

Budgets
- `month-select` defaults to the current month; `budget-row` count equals the API
- a month with no budgets shows `empty-state`; switching back reloads rows
- form labels Category and Limit; Category lists only expense categories
- empty submit shows field errors
- create shows a toast and a row with `$250.00`
- duplicate (category + month) shows a visible error toast
- edit limit (pre-fill `250.00` then `$300.25`)
- delete with Confirm removes the row with a toast

Keyboard
- Tab reaches the four nav links and `Add transaction`/`Add category`/`Add budget` on their pages
- Escape closes the add modal and the confirm dialog
- focus returns to the trigger button after the modal closes

Mobile 375x812
- nav links visible and inside the viewport on all four pages; `scrollWidth <= 375` everywhere
- modal form usable (Save reachable, validation shown, no overflow)

Other
- empty DB: Dashboard, Transactions, Categories and Budgets each show `empty-state`
- no console errors or page errors across the run. Browser "Failed to load resource ... 4xx" lines from the deliberate 409 tests are filtered out.

## API edge probes (curl against a temp DB), all conform to the spec
- `PATCH /api/transactions/:id {"type":"income"}` on an expense category: 400, details field `categoryId`
- `pageSize=101`: 400 (`pageSize`); `sort=foo`: 400 (`sort`); `page=0`, `minAmount=abc`, `categoryId=x`, `from>to`: 400 with the right fields
- `summary?month=2026-13`: 400 (`month`); budgets without `month`: 400
- `trend?months=25` and `months=0`: 400; `months=24` returns 24 entries
- CSV: `Content-Type: text/csv`, exact header, description `a, "b"` exported as `"a, ""b"""`, a notes value with a newline is quoted, amount `10.00`
- notes of 501 chars: 400 (`notes`); 500 chars: 201
- category name of 41 chars: 400 (`name`); 40 chars: 201
- color `#ABCDEF` stored as `#abcdef`; `#GGGGGG` and `#fff`: 400
- category name `"  food  "` conflicts with `Food`: 409 CONFLICT (trimmed, case-insensitive)
- amount 1.5, 100000001, and date `2026-02-30`: 400
- `PATCH /api/categories/:id {"type":"income"}`: 400 (`type`); same type plus a rename: 200
- budget on an income category: 400 (`categoryId`); non-existent category: 400; month `2026-13`: 400; duplicate: 409 CONFLICT; PATCH `limitCents:0`: 400; PATCH non-numeric id: 404
- malformed JSON: 400 VALIDATION_ERROR; unknown `/api/x`: 404 NOT_FOUND; DELETE missing transaction: 404; DELETE category in use: 409 CATEGORY_IN_USE
- a non-API path returns index.html (200)

## Observations that are not spec violations
- Minor: `TransactionForm` description input has `maxLength=200` and the category Name input has `maxLength=80`. This is looser than the 120 and 40 limits, but client validation still rejects over-limit values with a field error, so behavior is correct.
- The Transactions filter select labels read "Income / expense" and "Categories". They do not collide with `getByLabel('Type'|'Category')`, so the acceptance contract is unaffected.
- Not verified: WCAG AA color contrast (no automated contrast tool run) and the visual design.
