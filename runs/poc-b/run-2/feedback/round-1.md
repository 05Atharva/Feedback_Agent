# Feedback, round 1
VERDICT: PASS
COUNTS: blocker=0 major=0 minor=3 nit=1
GATES: typecheck_errors=0 lint_errors=0 build=ok tests=207/207 (skipped=0)

## Findings

### F1.1 [minor] Validation reports only some invalid fields when a date is invalid
- Area: backend
- Spec: §4.1, §4.4
- Evidence: POST /api/transactions with `date:"2026-02-30"` and `categoryId:99` returns 400 with details for `date` only.
- Expected: `details` lists each invalid field; the nonexistent categoryId should also appear.
- Actual: the categoryId check is skipped once another field fails.
- Suggested fix: run the category existence check independently of other field errors (only skip the type-match check when `type` is invalid).

### F1.2 [minor] Client tests print noisy Recharts "width(0) and height(0)" warnings
- Area: tests
- Spec: §6
- Evidence: `npm test` client output repeats "The width(0) and height(0) of chart should be greater than 0".
- Expected: clean test output.
- Actual: jsdom has no layout, so ResponsiveContainer warns on every chart render. Tests still pass.
- Suggested fix: mock ResponsiveContainer or give it a fixed size in the test setup.

### F1.3 [minor] Single 627 kB JS bundle
- Area: frontend
- Spec: n/a (non-functional)
- Evidence: vite build: `index-*.js 626.88 kB` (gzip 179 kB), with a chunk-size warning risk.
- Suggested fix: lazy-load routes or split the Recharts chunk.

### F1.4 [nit] Server error message grammar
- Evidence: `A expense category named "food" already exists`.
- Suggested fix: "An expense category ..." or "A category named ... already exists for expenses".

## What was verified and held up
- Contract probe, about 45 real requests against spec §4.
  - Category rules: trim, lower-case color, per-type case-insensitive uniqueness, immutable `type`.
  - Errors: malformed JSON, non-numeric id, unknown `/api` route and CATEGORY_IN_USE all returned the right status, code and body.
  - Transactions: type mismatch, pagination, a page beyond the end, filters, `q`, `from > to`, `pageSize=0`, PATCH validation on the resulting record, 204 and then 404.
  - CSV: exact header, RFC 4180 quoting of a field with an embedded newline, `Content-Type: text/csv`.
  - Budgets: progress maths (spent 1350 / limit 1000 gives remaining -350 and percentUsed 135), income category rejected, duplicate gives 409, bad month gives 400.
  - Summary and trend: totals, `byCategory`, zero-filled trend, months=25 and missing `end` give 400.
- `GET /transactions` under `npm start` returns the SPA (200).
- Testability contract §5.7: every required `data-testid` is present in the client source, plus the required button texts and `aria-label` Edit/Delete.
- Screenshots of all 4 routes at desktop and mobile (375px) looked clean and consistent. The dashboard has KPI cards, a donut with legend, budget bars with a distinct over-budget style, and a trend chart. The budgets page and the mobile layouts are good.
  - In full-page captures the fixed mobile bottom nav and desktop sidebar appear mid-page. This is an artifact of full-page screenshot capture of fixed elements, not a defect.
- Seed output: 11 categories, 170 transactions, 6 budgets (meets §2.1).
- No `// DEFECT:` markers found.

## Not verified
- Interactive UI flows (create/edit/delete forms, toasts, client-side validation messages, the CATEGORY_IN_USE message shown in the UI). Only the client tests and a static check of the testids cover these.
- WCAG AA contrast: judged visually only, no tool measurement.
- Keyboard navigation.
- `npm run test:coverage` and the coverage-summary.json output.
- Transactions and categories desktop screenshots were captured but not viewed.
