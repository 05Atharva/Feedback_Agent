# Ledgerly QA report (WP3 acceptance pass)

## What was run
- `npm run build`, then a seeded temp DB (102 tx, 12 categories, 5 budgets) and a second empty temp DB, each served by `npm start` on its own port (4850-4999).
- `qa/acceptance.mjs`: Playwright (Chromium) driving the real built app at 1440x900 and 375x812 using the spec 5.7 locators (labels, button names, roles, data-testids). Rerunnable end to end with `bash runs/poc-a/run-1/qa/run.sh` (builds, seeds fresh temp DBs, starts and stops both servers). Manual: `node runs/poc-a/run-1/qa/acceptance.mjs <seededUrl> [emptyUrl]` (needs a freshly seeded DB: the script mutates data). Exits non-zero on failure. Screenshots land in `qa/screenshots/`.
- `npm test`: 99 server + 83 client pass. `npm run test:coverage`: same counts pass; both `coverage-summary.json` files are written.

## Results: 33/34 checks pass
PASS: nav links and routing; deep-link reload on /budgets, /transactions, /categories; JSON 404 for unknown /api; dashboard cards in `$1,234.50` format equal to /api/summary; charts, legend and budget progress render; month selector changes dashboard and budgets data; empty month shows empty-state; transaction create/edit/delete via modal (toast, row, verified via API, Cancel keeps the record); client validation (empty submit, `12.505`, `abc`, `0`, `-5` give linked `form-error`s); category dropdown filtered by type; server error on a stale category is visible and the dialog stays open; search, type filter, pagination next/prev; Export CSV (header exact, rows match filter); category create (color stored lower-case), duplicate name message, edit with Type disabled, type filter, delete unused, delete in-use shows the server CATEGORY_IN_USE text; budget create/validation/edit/delete, already-budgeted categories not offered, over-budget bar and "Over budget" label distinct; keyboard (Tab reaches nav, Export CSV, Add transaction; focus moves into the dialog, Esc closes and restores focus, Esc closes confirm); every control labelled; unknown route page; empty DB empty-states on all 4 pages and a first-run flow (`1,234.50` amount accepted); mobile menu, no horizontal overflow on all pages incl. open modal, mobile CRUD; no unexpected console errors (deliberate 400/409 responses excluded).

FAIL: 1 (defect D1 below).

## Defects (ranked)

### D1 - Medium - spec 5.7.1: `getByLabel('Type')` is ambiguous on /categories
- Steps: open /categories, click `Add category`, run `page.getByLabel('Type')` (an acceptance test not scoped to the dialog).
- Expected: one match (the form's Type select). Actual: 2 matches, so Playwright strict mode throws. The second is the filter group `<div role="group" aria-label="Filter categories by type">`, whose label contains "type" (getByLabel is a case-insensitive substring match).
- Likely fix: rename the group's `aria-label` (e.g. "Show categories") or use a `role="tablist"`/`aria-labelledby` with text that has no "type". File: `app/client/src/pages/Categories.tsx` (~line 75). The same hazard was already avoided on /transactions (filters labelled Show/Group). Because a hidden acceptance test could well call `page.getByLabel('Type')` on the Category form, this is worth fixing.

### Low / observations (no spec violation)
- D2 Low: on mobile, long budget category names truncate on the dashboard ("Dining ..." next to the Over budget badge). `Dashboard.tsx` / `BudgetBar.tsx`.
- D3 Info: the `toast` testid wrapper exists only while a toast is shown (fine), but it holds all stacked toasts, so `getByTestId('toast')` can match a container with several messages. Tests should use `.first()` or text filter.
- D4 Info: the client JS bundle is 763 kB (Vite warning); no code splitting.
- Mobile nav closes slightly after the route change (a same-tick `isVisible` check can race; no user impact).
- Colour contrast (WCAG AA) was not measured by tooling; visual review of screenshots found nothing obviously low-contrast.

No server or API defects found in the UI-driven flows.
