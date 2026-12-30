# PRE-CORE/V544 — V335 initial-faction snapshot fixture alignment

## Result

**Production behavior unchanged.** This unit repairs an obsolete regression fixture after the V533 cohort-world-graph invariant became mandatory for initial faction snapshots.

## Evidence and root cause

- Full PRE workflow Run #1484 (`52809611414`) passed steps 1–189, including TypeScript, Vite production build, PRE-11's real 360/3,600-day WorldTick integration, PRE-09 qualification/book/tool gates, PRE-07 V533–V535, PRE-04 V536–V538, and the V375 archive source-index test in the final aggregate sequence.
- Step 190 failed in `test:v335-technique-runtime` at `tests/v335-technique-runtime.test.mjs` when its legacy `createInitialFactionSnapshot` fixture omitted `worldCountries`.
- The current production contract in `domain/factionSnapshotRules.ts` intentionally requires the complete world faction graph and runs `validateFactionCohortWorldGraph` before capturing the snapshot. Relaxing that gate would undo V533 and permit a faction snapshot to bypass the authoritative cohort graph.

## Change

- Added a complete country → city → faction graph to the V335 test fixture, with explicit empty `memberCohorts`, `unitTemplates`, and `unitCohorts`.
- Added an assertion that a snapshot request without `worldCountries` fails closed with the existing complete-world-graph error.
- Passed the full graph into the successful snapshot creation call.
- No production code, game rules, dual-mode behavior, content policy, identity model, or save format was changed.

## Acceptance

- **Fixture correction committed:** `ebc4a0b0fa28ebc2e4b23a53baa3ceb26931f1da450ef81e329e5f4d36f95fb6`.
- Targeted `test:v335-technique-runtime` and a fresh full PRE workflow are pending; do not mark this unit closed until the fresh workflow passes.
- Run #1484 is recorded as a regression-fixture failure, not a production-code failure. Its other 189 substantive steps passed.

## Continuation

On the next checkpoint, verify the active branch HEAD and latest repository `pushed_at`, then use the new full PRE workflow run to close V544. Preserve the V533 full-world-graph gate.
