# PRE-11/V529-04 — Production NPC Insight in 1-Year / 10-Year WorldTick Cruise

## Unit boundary

- Extends the existing `PRE-11/V529-01` long-span Cruise/WorldTick integration and `V529-02`/`V529-03` production work-attendance and owned-book-study coverage.
- Does not duplicate `V338` NPC insight candidate/contract rules or `V339` scheduler/executor-boundary assertions. This unit exercises the production insight path through the same real daily Cruise/WorldTick orchestration.
- It does not change the player-facing insight action, candidate ordering, duration, or ability-generation rules.

## Production path and fixture

- Production `handleStoryCruiseAction` → daily `advanceTimeAndWorld` → NPC intent/goal reconciliation → `createNpcInsightGoalContract` → WorldTick task enqueue/ready transition → `executeReadyNpcInsightTasks` → production `executeNpcInsightDuringWorldTick`.
- Adds one separate male NPC with valid enlightenment aptitude and no pre-existing skills. Existing protagonist and female work/book-study NPC fixtures remain unchanged.
- The deterministic Store/ECS, outer authoritative-mutation/TurnTransaction wrapper and archive repository remain test adapters. The ability service, insight rules, action handler, scheduler and WorldTick runtime task transitions are production code.

## Required assertions

- At least one real insight action executes in both 360-day and 3,600-day game-calendar simulations.
- Every task ID and generated ability ID is unique; each generated ability remains in the authoritative NPC skill state.
- Each ability retains `source: 悟道` and its exact `learningSources` enlightenment provenance; each execution has one corresponding authoritative NPC learning memory.
- The male NPC never receives `femaleOnly`, `femaleNpcOnly` or `dualCultivation` abilities. Female-only dual-heart insight remains governed by the existing female-specific candidate template and is not broadened.
- Existing work attendance, owned-book study, salary, passive income, cultivation, relationship projection and archive-adapter assertions remain active.

## Validation status

- Test: `tests/pre11-real-worldtick-cruise.integration.test.mjs` (existing `test:pre11-real-worldtick-cruise`; no new runner).
- CI status: PENDING on the source commit; no closure is claimed until the targeted step and full workflow pass.
- Real-browser/IndexedDB restore and production database/transaction adapters are outside this unit.

**Status: IMPLEMENTED / CI_PENDING for PRE-11/V529-04. PRE-11 remains OPEN.**
