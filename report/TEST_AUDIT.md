# Hidden test validity audit

Done after all 6 apps were measured with the sealed suite (hash verified:
`bf4feaa3990123d18f89388117a682d9df8a357aea7342caf9f47707e874f4a7`, 9 files).
The sealed tests were **not** edited. Pre-registered scores stay the primary result.

## 1. Rule 5.2: tests failing on all 6 apps
**None.** No test failed on more than 3 apps, so no test is excluded.

| Failures | Test | Apps |
|---|---|---|
| 3 | e2e: no serious/critical axe violations on `/` | B1, B2, B3 |
| 2 | e2e: no horizontal overflow at 375px on `/categories` | A2, B3 |
| 1 | e2e: no horizontal overflow at 375px on `/` | A2 |
| 1 | e2e: pagination shows 20 per page | A3 |
| 1 each | e2e: no serious/critical axe violations on `/transactions`, `/categories`, `/budgets` | B1 |

All 68 API tests and all 12 contract tests passed on all 6 apps.

## 2. Test defect found: "pagination shows 20 per page" (race in the test)
- **Symptom (A3 only):** after clicking `pagination-next`, 20 rows are shown instead of 5.
- **Cause:** the `search()` helper fills the search box and then calls
  `page.waitForLoadState('networkidle')`, which returns immediately once the page has
  already reached that state. A3 debounces search input by 300 ms (`useDebounced`, a common
  and spec-compliant design). So the test's "20 rows" check passes on the *unfiltered* list
  (the shared test DB already holds many transactions), the test clicks Next, and then the
  debounced search lands and correctly resets to page 1 (`useEffect(() => setPage(1), [filters])`).
- **Evidence:** rerunning only this test against A3 three times gave 1 pass, 2 fails. The app
  behaves correctly for a person who types and then pages; only the test's timing is wrong.
- **Decision:** classified as a **test defect**, not an app defect. Primary scores are kept
  as pre-registered (A3 = 109/110). Results also report a **sensitivity analysis** that
  counts this test as passed for A3 (A3 = 110/110). The conclusion is checked under both.
- **Fairness note:** only failing tests were rerun here, to diagnose them. Reruns are never
  used to raise any app's primary score.

## 3. Real defects (kept as failures)
- **`svg-img-alt` (serious)**: chart SVGs with `role="img"` and no accessible name on the
  dashboard. B1, B2, B3.
- **`aria-prohibited-attr` (serious)**: an `aria-label` on an element whose role forbids it,
  on every route. B1.
- **Horizontal overflow at 375px**: page wider than the phone viewport (385px and 622px on A2,
  472px on B3 `/categories`), i.e. tables or rows that don't wrap or scroll inside a container.

## 4. Static-analysis label note
`sharedLint.byRule.parse` in `metrics.json` is not a parse error. It is ESLint's notice that
an inline `// eslint-disable-next-line ...` comment was ignored because the shared config sets
`noInlineConfig` (so no app can switch rules off for itself). A1, B2 and A3 have one each. They
count as warnings, identically for every app; the underlying rule violation is also counted.
