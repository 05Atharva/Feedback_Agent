# Blind judging rubric (frozen with the pre-registration)

Score each criterion **1–5** using the anchors. Write the evidence first, then the score.
3 = "meets the spec competently". 5 = "excellent, hard to improve". Use the full range.

| id | Criterion | What to look at |
|---|---|---|
| `ui_visual` | Visual design | Screenshots: hierarchy, spacing, typography, color use, consistency across pages, chart readability. |
| `ui_responsive` | Responsive layout | Mobile screenshots: nothing cut off, usable navigation, readable tables/cards. |
| `ux_states` | UX states and feedback | Code + screenshots: empty, loading, error and success states; confirmations; form validation messages. |
| `fe_architecture` | Frontend code quality | Component structure, reuse, a single API client, hooks, typing, no duplicated fetch logic, readable naming. |
| `be_architecture` | Backend code quality | Layering (routes, validation, data access), parameterised SQL, consistent error handling, typing, readability. |
| `validation_robustness` | Validation and robustness | Server validation completeness, edge cases (dates, money, ids), error envelope consistency, no leaked internals. |
| `test_quality` | Builder test-suite quality | Do the project's own tests check real behaviour, including unhappy paths? Isolation, naming, meaningful assertions (not just counts). |
| `docs_dx` | Docs and developer experience | README accuracy, scripts work as documented, DECISIONS.md useful, sensible project layout. |

## Anchors (apply to every criterion)
- **1 Poor**: broken or missing; a reviewer would block it.
- **2 Weak**: works partially; several clear problems.
- **3 Competent**: does what the spec asks; a few rough edges.
- **4 Strong**: clean, consistent, thoughtful; minor nits only.
- **5 Excellent**: polished and exemplary; little to improve.

## Procedure
1. For every app, in the order given: read `metrics.json`, view all 8 screenshots, then read the code (server first, then client, then tests, then docs).
2. Score all 8 criteria, with evidence.
3. Calibration pass: put all apps side by side per criterion, check the ordering makes sense, and adjust with a written reason.
