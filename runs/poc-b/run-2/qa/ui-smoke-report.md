# Ledgerly UI smoke report (poc-b-run-2)

Script: `qa/ui-smoke.mjs` (Playwright chromium, desktop 1280x900, mobile 375x812).
Raw results: `qa/results-empty.json`, `qa/results-seeded.json`. Failure/mobile screenshots: `qa/shots/`.
Run against `node server/dist/index.js` (PORT 4337, fresh temp DB). Phase 1 on an empty DB, then `npm run seed`
(11 categories, 170 transactions, 6 budgets) for phase 2. Server stopped afterwards. Nothing under `app/` was modified.

Totals: empty phase 10 PASS / 0 FAIL; seeded phase 38 PASS / 2 FAIL (both the same root cause, see Defects).

## Results

| # | Check | Result | Evidence |
|---|---|---|---|
| 1a | `getByTestId('nav')` has links Dashboard/Transactions/Categories/Budgets | PASS | 4 links found by role=link name |
| 1b | Each nav link navigates | PASS | -> /transactions, /categories, /budgets, / and h1 matches |
| 1c | Deep-link reload /categories, /budgets, /transactions | PASS | h1 renders after reload |
| 1d | Active nav link gets aria-current | PASS | Transactions aria-current=page; non-active null |
| 1e | Deep-link reload with data | PASS | 11 category rows, 5 budget rows |
| 2a | Dashboard empty-state (empty DB) | PASS | "No data yet ... Record your first transaction"; summary-income `$0.00` |
| 2b | /transactions empty-state | PASS | "No transactions yet ..." |
| 2c | /categories empty-state | PASS | "No categories yet ..." |
| 2d | /budgets empty-state | PASS | "No budgets for November 2026 ..." |
| 2e | Add transaction with no categories | PASS | Category options only "Select a category", no crash |
| 2f | Add budget with no categories | PASS | hint "Every expense category already has a budget this month." (wording slightly misleading when there are simply no categories, cosmetic) |
| 3a | Add category via labels Name/Type/Color, Save | PASS | toast "Category added"; `category-row` shown; API color `#123abc` (Color driven with `getByLabel('Color',{exact:true})`) |
| 3a2 | Unscoped `getByLabel('Name'/'Type'/'Color')` unambiguous | FAIL | see D1 |
| 3b | Empty name -> `form-error` beside Name, no request | PASS | "Name is required"; 0 mutating requests |
| 3c | Duplicate name same type (case-insens.) | PASS | toast + inline `form-error`: "An expense category named "QA CAT ..." already exists"; dialog stays open |
| 3d | Same name, other type allowed | PASS | 2 rows |
| 3e | Edit (aria-label Edit): Type disabled, prefilled, rename, Save | PASS | toast "Category updated"; row renamed |
| 3f | Delete unused category -> Confirm | PASS | toast "Category deleted"; row gone |
| 3g | Delete category in use | PASS | toast shows server message "Category is used by transactions or budgets and cannot be deleted"; row remains |
| 4a | Category options match selected type | PASS | expense 8 [Dining Out..Utilities], income 3 [Freelance, Interest, Salary]; round trip stable |
| 4b | Unscoped `page.getByLabel('Type'/'Category'/'Date')` in Transaction modal | FAIL | see D1 (counts Type 2, Category 2, Date 3) |
| 4c | Invalid amounts `0`, `abc`, `1.234`, empty | PASS | `form-error` beside Amount: "Amount must be greater than 0" / "Enter a valid amount, e.g. 12.50" / "Amount can have at most 2 decimal places" / "Amount is required"; 0 requests |
| 4d | Empty required fields | PASS | 3 form-errors (Amount, Category, Description) |
| 4e | Create "12.50" -> `$12.50` + toast | PASS | toast "Transaction added"; row text contains `$12.50`; API amountCents=1250; notes with comma/quotes stored |
| 4f | Edit pre-fills, Save updates | PASS | prefill Type/Amount `12.50`/Category/Date/Description/Notes correct; update to 1234.5 -> row `$1,234.50`, toast "Transaction updated" |
| 4g | Cancel closes without change | PASS | no request, text unchanged |
| 4h | Delete: Cancel keeps; Confirm removes + toast | PASS | toast "Transaction deleted"; row gone |
| 4i | `filter-type` values `""`, expense, income | PASS | option values exactly `["","expense","income"]`; expense total 154, income 16, all 170; matches API |
| 4j | Category filter | PASS | Dining Out total 28 == API |
| 4k | Date-range filter (`filter-from`/`filter-to`) | PASS | 2026-09-01..28 -> 30 == API |
| 4l | `search-input` | PASS | "coffee" -> 7 rows; nonsense -> `empty-state` "No matching transactions" |
| 4m | Sort control (`sort-select`) | PASS | amount asc / -amount desc / date asc verified against API |
| 4n | Pagination | PASS | prev disabled on p1; next -> "21–40 of 170"; prev restores; last page (9) has 10 rows, next disabled |
| 4o | Export CSV | PASS | download `transactions.csv`; header exactly `id,date,type,category,description,amount,notes`; income filter -> 16 rows == total (all type=income); unfiltered -> 170 rows (not paginated); toast "CSV export downloaded" |
| 5a | Budgets `month-select` default | PASS | value `2026-11` |
| 5b | Add budget (expense only) | PASS | no income categories offered; row shows Limit `$250.00`, Spent `$0.00`, Remaining `$250.00`, `role=progressbar` aria-valuenow=0; toast "Budget added" |
| 5c | Duplicate budget -> visible error | PASS | toast and inline error "A budget for this category already exists for 2026-11" (provoked by creating the duplicate via API while the modal was open, since the UI hides already-budgeted categories) |
| 5d | Edit limit | PASS | Category disabled; prefill `250.00`; -> `$300.00`; toast "Budget updated" |
| 5e | Seeded budget values | PASS | Dining Out limit $192.00 / spent $177.82 / remaining $14.18 == API; 7/7 rows |
| 5f | month-select changes list | PASS | 2026-10 -> 1 row == API |
| 5g | Delete budget -> Confirm | PASS | toast "Budget deleted"; row gone |
| 6a | summary-income/expense/net == `/api/summary` | PASS | `$5,216.80` / `$3,108.30` / `$2,108.50` == 521680/310830/210850 cents |
| 6b | Dashboard month-select changes data | PASS | 2026-11 expense $3,108.30 -> 2026-10 $2,960.84 (== API); Next-month button returns |
| 6c | Charts render | PASS | 4 `svg.recharts-surface`, 16 pie sectors, 12 bars, 8 legend items, 6 progressbars |
| 7a | Tab reaches nav links and Add buttons; focus visible | PASS | all 4 nav links + Add transaction/category/budget reached; computed outline/box-shadow present |
| 7b | Escape closes modals and confirm dialog | PASS | focus moves into dialog; Esc closes; focus returns to the opener |
| 7c | Enter submits; focus trap | PASS | 12 Tabs stay in dialog |
| 8 | Mobile 375px | PASS | scrollWidth 375/375 on /, /transactions, /categories, /budgets (with seeded data); nav link inside viewport; modal no h-scroll |
| - | No console / page errors | PASS | none |

## Defects

### D1 (FAIL 3a2, 4b): visible-label query is ambiguous because extra aria-labels contain the required label words
Severity: medium to high for the hidden acceptance tests (Playwright `getByLabel(text)` is a case-insensitive substring match and is strict, so a >1 match throws).

Repro (Transactions): open `/transactions`, click `Add transaction`, run `page.getByLabel('Type')`.
Expected: 1 element (the form's Type select). Actual counts: `Type` 2, `Category` 2, `Date` 3 (the other matches are the page's filter controls behind the modal, whose sr-only labels are "Filter by type", "Filter by category", "From date", "To date"). Only `Amount`, `Description`, `Notes` are unique.

Repro (Categories): open `/categories`, click `Add category`, run `page.getByLabel('Color')` -> 12 elements; `page.getByLabel('Type')` -> 2.
Matches for Color: the color input, `role=group aria-label="Color presets"`, and 10 preset buttons `aria-label="Use color #ef4444"` etc. Matches for Type: the form select plus `role=group aria-label="Filter categories by type"` on the page.

Dialog-scoped (`getByRole('dialog').getByLabel(...)`) and `{exact:true}` queries work, so a test written that way passes. An unscoped test fails.

Likely files and fix (rename so no label contains Type/Category/Date/Color, case-insensitively):
- `client/src/pages/TransactionsPage.tsx` sr-only labels at lines ~157-225 ("Filter by type", "Filter by category", "From date", "To date"). Use words like "Kind", "Group", "From", "To", or use `aria-label` values without those substrings.
- `client/src/pages/CategoriesPage.tsx` line ~67 `aria-label="Filter categories by type"` (also add `aria-hidden` to the page behind the modal, which would stop role/label queries seeing it, or rename).
- `client/src/components/CategoryForm.tsx` lines ~91-103: group `aria-label="Color presets"` and buttons `aria-label="Use color #..."`. Rename to e.g. `Swatches` / `Preset #ef4444`.
- Alternative: make the modal inert for the page behind it (`inert` / `aria-hidden` on the app root while a modal is open); this fixes the Transactions case but not the Category-form Color/Type case, which are inside the dialog or in its own group.

## Observations (not failures)
- Budget Category dropdown deliberately lists only expense categories without a budget for the month, so the duplicate-budget error is reachable only through a race (verified through the server message). Fine per spec.
- Toasts stack (e.g. "Transaction added" is still visible when "Transaction updated" appears); `getByTestId('toast')` then matches multiple elements, so a strict-mode `getByTestId('toast')` assertion right after a second action in the same 5 s window would hit a strict violation. Tests that use `.first()`/`.filter({hasText})` are fine.
- Empty-DB Add budget hint says "Every expense category already has a budget this month." even when no expense categories exist at all (cosmetic).
