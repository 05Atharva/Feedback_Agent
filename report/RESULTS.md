# Results: POC A (no feedback) vs POC B (feedback agent)

Generated 2026-11-29T17:12:05.991Z. n = 3 (A) / 3 (B) runs.

With n=3 per arm these are descriptive statistics. "Clear" = the two arms' ranges do not overlap.

| Metric | A mean ± sd | B mean ± sd | Δ (B−A) | Δ % | Better | Clear |
|---|---|---|---|---|---|---|
| Hidden acceptance tests passed (%) | 99.10 ± 0.90 | 97.90 ± 1.37 | -1.20 | -1.2 | A |  |
|   API contract tests (%) | 100 ± 0 | 100 ± 0 | 0 | 0 |  |  |
|   UI testability contract (%) | 100 ± 0 | 100 ± 0 | 0 | 0 |  |  |
|   E2E flows + responsive + a11y (%) | 96.67 ± 3.35 | 92.23 ± 5.08 | -4.43 | -4.6 | A |  |
| Blind judge mean score (1-5) | 4.25 ± 0.45 | 4.04 ± 0.08 | -0.21 | -4.9 | A |  |
| TypeScript errors | 0 ± 0 | 0 ± 0 | 0 | - |  |  |
| Shared-lint errors | 0.33 ± 0.58 | 0.33 ± 0.58 | 0 | 0 |  |  |
| Shared-lint warnings | 29 ± 4.36 | 24.67 ± 2.08 | -4.33 | -14.9 | B |  |
| Functions with complexity > 10 | 11.67 ± 2.08 | 10 ± 1 | -1.67 | -14.3 | B |  |
| Duplicated lines (%) | 2.33 ± 0.31 | 2.00 ± 0.63 | -0.32 | -13.9 | B |  |
| Builder-written tests (count) | 268.33 ± 97.45 | 182 ± 42.32 | -86.33 | -32.2 | A |  |
| Builder-written tests failing | 0.67 ± 1.15 | 0 ± 0 | -0.67 | -100 | B |  |
| Line coverage (%) | 95.23 ± 1.46 | 96.77 ± 1.00 | 1.53 | 1.6 | B |  |
| Branch coverage (%) | 90.87 ± 3.74 | 90.43 ± 1.59 | -0.43 | -0.5 | A |  |
| Lighthouse performance | 99 ± 1 | 100 ± 0 | 1 | 1 | B |  |
| Lighthouse accessibility | 100 ± 0 | 98.67 ± 2.31 | -1.33 | -1.3 | A |  |
| Lighthouse best practices | 100 ± 0 | 100 ± 0 | 0 | 0 |  |  |
| axe serious+critical violations | 0 ± 0 | 2.33 ± 2.31 | 2.33 | - | A | yes |
| Browser console errors | 0 ± 0 | 0 ± 0 | 0 | - |  |  |
| Production LOC | 3876.33 ± 37.75 | 3684 ± 38.35 | -192.33 | -5 |  | yes |
| Test LOC / prod LOC | 0.57 ± 0.11 | 0.49 ± 0.04 | -0.08 | -13.4 | A |  |
| Total tokens (incl. cache reads) | 17789065 ± 3751097.14 | 19767380.33 ± 4480127.80 | 1978315.33 | 11.1 | A |  |
| Output tokens | 285245 ± 35114.14 | 274209 ± 19072.35 | -11036 | -3.9 | B |  |
| API-equivalent cost (USD) | 8.80 ± 1.09 | 8.46 ± 1.35 | -0.34 | -3.9 | B |  |
|   of which feedback agent (USD) | 0 ± 0 | 0.18 ± 0.04 | 0.18 | - |  | yes |
| Cost per hidden test passed (USD) | 0.08 ± 0.01 | 0.08 ± 0.01 | -0.00 | -2.7 | B |  |
| Wall-clock time (min) | 51.67 ± 18.10 | 87.80 ± 44.23 | 36.13 | 69.9 | A |  |
| Subagent spawns | 4.67 ± 1.15 | 7 ± 2 | 2.33 | 50 |  |  |
| Feedback rounds | 0 ± 0 | 1 ± 0 | 1 | - |  | yes |

## Per run

| id | blindCode | hiddenPassRate | judgeMean | typecheckErrors | lintErrors | ownTestsTotal | coverageLines | lhAccessibility | costUsd | wallClockMin | feedbackRounds |
|---|---|---|---|---|---|---|---|---|---|---|---|
| poc-a/run-1 | app-2174 | 100 | 4.63 | 0 | 1 | 182 | 94.20 | 100 | 7.82 | 69.80 | 0 |
| poc-a/run-2 | app-A13A | 98.20 | 3.75 | 0 | 0 | 249 | 96.90 | 100 | 8.62 | 33.60 | 0 |
| poc-a/run-3 | app-7020 | 99.10 | 4.38 | 0 | 0 | 374 | 94.60 | 100 | 9.97 | 51.60 | 0 |
| poc-b/run-1 | app-233D | 96.40 | 4 | 0 | 0 | 188 | 97.90 | 96 | 9.41 | 132.90 | 1 |
| poc-b/run-2 | app-42C6 | 99.10 | 4.13 | 0 | 1 | 221 | 96 | 100 | 9.05 | 86 | 1 |
| poc-b/run-3 | app-4838 | 98.20 | 4 | 0 | 0 | 137 | 96.40 | 100 | 6.92 | 44.50 | 1 |

## Feedback loop convergence (POC B)

| run | round | verdict | blocker | major | minor | nit | accepted | rejected |
|---|---|---|---|---|---|---|---|---|
| poc-b/run-1 | 1 | PASS | 0 | 0 | 2 | 1 | 3 | 0 |
| poc-b/run-2 | 1 | PASS | 0 | 0 | 3 | 1 | 4 | 0 |
| poc-b/run-3 | 1 | PASS | 0 | 0 | 2 | 1 | 3 | 0 |
