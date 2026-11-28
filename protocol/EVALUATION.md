# Evaluation protocol (after all 6 runs have `DONE`)

1. **Collect runs on `main`.** Merge each run branch into `main` (each touches only its own
   `runs/poc-x/run-n/`, so there are no conflicts).
2. **Install the evaluator:** `npm install --prefix evaluation`, `npm install --prefix tools`.
3. **Unseal the hidden tests:**
   - copy `../Feedback_Agent_sealed/hidden-tests/` (without `node_modules`) to `evaluation/hidden-tests/`
   - `node evaluation/scripts/seal-hash.mjs evaluation/hidden-tests` must print the hash in `evaluation/SEALED_TESTS.sha256`
   - `npm install --prefix evaluation/hidden-tests`
4. **Measure every run** (same machine, nothing else heavy running):
   `node evaluation/scripts/measure.mjs runs/poc-a/run-1` … for all 6.
5. **Tokens:** `node evaluation/scripts/tokens.mjs poc-a-run-1 --out runs/poc-a/run-1/tokens.json` … for all 6.
6. **Test validity audit** (EXPERIMENT.md §5.2): list tests that failed on all 6 apps, decide, and log it in `report/TEST_AUDIT.md`.
7. **Blind:** `node evaluation/scripts/blind.mjs`. Review any "possible unblinding text" it prints. Neutral redaction of those strings is allowed and gets logged.
8. **Judge:** new session (Opus 5.5) with this prompt:
   ```
   Spawn the `judge` agent with: the app list in blind/APPS.txt, evaluation/rubric.md and
   spec/APP_SPEC.md. Do not read anything else yourself and do not add opinions.
   ```
9. **Compare:** `node evaluation/scripts/compare.mjs` → `report/RESULTS.md`, `report/results.json`.
10. **Write-up:** charts and blog draft from `report/results.json`, plus qualitative examples from `RUN_LOG.md` and `feedback/round-*.md` files.
