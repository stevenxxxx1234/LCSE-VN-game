# PRE-11/V529-05 — Production NPC practice over 1-year / 10-year Cruise

## Unit boundary

- Unit: `PRE-11/V529-05`.
- Extends V529-01 Cruise/WorldTick orchestration and the production service coverage in V529-02 work attendance, V529-03 owned-book study and V529-04 insight.
- Does not duplicate V337 practice task lifecycle or V339 scheduler/executor-boundary coverage. This unit proves the production practice service is reached through real daily Cruise/WorldTick execution.
- It does not change player training, NPC goal priority, practice cadence, skill potential, or the existing practice time budget.

## Production path

Production `handleStoryCruiseAction` → daily `advanceTimeAndWorld` / `advanceTimeAndWorldCore` → `ensureNpcAgentProfile` / `decideNpcIntent` → practice actor budget → `createNpcPracticeGoalContract` → WorldTick enqueue/ready/start/complete → production `executeNpcPracticeDuringWorldTick` → skill/active-method/memory readback.

The action handler, NPC practice rules, WorldTick runtime transitions and ability service are production code. Store/ECS, outer authoritative mutation/TurnTransaction and archive repository remain deterministic test adapters; this is not a browser/IndexedDB test.

## Fixture contract

- A male NPC already owns one ordinary, trainable V2 main-heart method; it is not female-only or dual-cultivation.
- The method begins inactive. The first production practice action must atomically activate the known method and advance its existing proficiency/progression state.
- No insight, book-study or work action is assigned to this practice NPC; the active zero-salary Profession only prevents the unrelated unemployed income goal from outranking the practice goal.
- Practice must not create a new ability, invent cultivation/spirit EP gains, or bypass the production practice contract.

## Acceptance assertions

- At least one production practice action executes in both the 360-day and 3,600-day game-calendar cruises.
- Every practice task ID is unique; each invocation returns a production result and one authoritative `memory:npc-practice` receipt.
- The original ability remains in Character skills, the active cultivation method is read back as that exact ability ID, and proficiency or running tier advances.
- Each practice result preserves the exact cultivation/spirit EP values observed immediately before the practice command; world-tick passive growth remains a separate existing path.
- Existing V529-01/02/03/04 assertions for cruise orchestration, salary/income, work attendance, owned-book study, insight provenance, relationships and archive adapter remain active.

## Validation status

- Test: `tests/pre11-real-worldtick-cruise.integration.test.mjs`, existing `test:pre11-real-worldtick-cruise`; no duplicate runner.
- CI: PENDING. Closure requires the V529-05 integration step and complete PRE workflow on the exact commit.
- Real-browser/IndexedDB restore, autonomous job search/application, social encounters and long-run archive recovery are outside this unit.

**Status: IMPLEMENTED / CI_PENDING for PRE-11/V529-05 only. PRE-11 remains OPEN.**
