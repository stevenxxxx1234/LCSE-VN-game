# PRE-CORE/V544 — V335 initial-faction snapshot fixture alignment

## Result

**Production behavior unchanged.** This unit repairs an obsolete regression fixture after the V533 cohort-world-graph invariant became mandatory for initial faction snapshots.

## Evidence and root cause

- Full PRE workflow Run #1484 (`52809611414`) passed steps 1–189, including TypeScript, Vite production build, PRE-11's real 360/3,600-day WorldTick integration, PRE-09 qualification/book/tool gates, PRE-07 V533–V535, PRE-04 V536–V538, and the V375 archive source-index test in the final aggregate sequence.
- Step 190 failed in `test:v335-technique-runtime` at `tests/v335-technique-runtime.test.mjs`. The successful snapshot fixture was missing `worldCountries`; after that was fixed, the legacy negative assertion for an unresolved member still omitted `worldCountries`, so it failed at the earlier complete-world-graph gate instead of reaching the intended member-identity resolver.
- The current production contract in `domain/factionSnapshotRules.ts` intentionally requires the complete world faction graph and runs `validateFactionCohortWorldGraph` before capturing the snapshot. Relaxing that gate would undo V533 and permit a faction snapshot to bypass the authoritative cohort graph.

## Change

- Added a complete country → city → faction graph to the V335 test fixture, with explicit empty `memberCohorts`, `unitTemplates`, and `unitCohorts`.
- Added an assertion that a snapshot request without `worldCountries` fails closed with the existing complete-world-graph error.
- Passed the full graph into the successful snapshot creation call.
- Corrected the missing-member negative fixture to mutate the authoritative faction row inside a complete cloned `worldCountries` graph, so it reaches and verifies the intended `无法唯一解析` member-identity failure after the Cohort graph gate.
- No production code, game rules, dual-mode behavior, content policy, identity model, or save format was changed.

## Acceptance

- **Fixture correction commits:** `ebc4a0b0fa28ebc2e4b23a53baa3ceb26931f1da450ef81e329e5f4d36f95fb6` (initial full graph fixture) and `87d294858692fae5c69f40120da3f74dec93fe10a1b97e153021ea0da0b01acd` (negative-path graph fixture).
- Run #1485 (`52820927953`) confirmed the first correction was insufficient and failed at the second negative assertion; the second correction is now committed. Run #1495 (`52830230053`) was triggered by the second fixture correction, but it predates the follow-up PRE-11 harness export correction and is not the final acceptance candidate. Run #1496 (`52830597917`) on HEAD `7e6bffd...` includes both the corrected V335 negative fixture and the PRE-11 harness getter stub; do not mark this unit closed until its V335 step and remaining full workflow pass.
- Run #1484 is recorded as a regression-fixture failure, not a production-code failure. Its other 189 substantive steps passed.

## Continuation

On the next checkpoint, verify the active branch HEAD and latest repository `pushed_at`, then use the new full PRE workflow run to close V544. Preserve the V533 full-world-graph gate.
