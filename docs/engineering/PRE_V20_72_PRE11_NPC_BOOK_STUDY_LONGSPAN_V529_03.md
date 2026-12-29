# PRE-11/V529-03 — Real NPC Owned-Book Study in 1-Year / 10-Year Production WorldTick Cruise

## Unit identity and deduplication

- Unit: `PRE-11/V529-03`.
- Extends V529-01 (production Cruise/WorldTick long-span orchestration) and V529-02 (production NPC work-attendance service).
- Does not duplicate V340/V342 rule and executor-boundary coverage. Those tests verify the NPC book-study domain contract and execution guards; V529-03 verifies that the actual service is reached through the real Cruise/WorldTick task lifecycle over a long simulation.
- It does not change the player's `studyAbilityBook` time-advance path.

## Production path

- Production `handleStoryCruiseAction` → `executeStoryCruiseTickPlan` → daily `advanceTimeAndWorld` / `advanceTimeAndWorldCore`.
- Production NPC intent reconciliation creates the book-study goal from an already-owned book.
- Production WorldTick scheduler enqueues the stable book-study task.
- The test executes production `processWorldTickRuntime`, `executeReadyNpcBookStudyTasks`, and `executeNpcBookStudyDuringWorldTick`; the runtime transition adapter uses the production `enqueueWorldScheduledTask` and `transitionReadyWorldScheduledTask` rules.
- Production ability service validates the due contract, current book ownership/fingerprint, learning eligibility, canonical technique reference, and authoritative skill/source/memory readback.

## Fixture and verified contract

- One female NPC owns exactly one ordinary Tier-1 technique book in her Character inventory; the book defines one ordinary main-cultivation technique. The protagonist is a separate male Character.
- The NPC's existing low-priority observation goal is preserved; deterministic NPC goal arbitration selects the higher-priority owned-book study goal.
- 360-day game-calendar cruise: exactly one production book-study invocation, one unique learning-memory receipt, one completed WorldTick task.
- 3,600-day game-calendar cruise: exactly one production book-study invocation, one unique learning-memory receipt, one completed WorldTick task.
- The learned ability contains the exact source book ID in both `sourceBookIds` and `learningSources`.
- The physical book remains in the same NPC inventory after learning; no book consumption, purchase, transfer or item creation occurs.
- V529-02 work-attendance service continues to execute once per daily scheduled shift in the same integration fixture. Salary, passive-income, cultivation, relationship readback and archive-adapter assertions remain intact.

## Test boundary

- Production: Cruise action handler, WorldTick orchestration, NPC book-study scheduler, WorldTick runtime task rules, ability service and ability/technique domain rules.
- Deterministic adapters remain for Store/ECS persistence, the outer authoritative-mutation/TurnTransaction wrapper and archive repository. This is not real-browser or IndexedDB recovery.
- Only one book is eligible in this fixture, so this does not establish multi-book prioritization, book purchasing/transfer, market availability or long-run learning balance.

## Validation

- Extended test: `tests/pre11-real-worldtick-cruise.integration.test.mjs`.
- Existing npm command reused: `test:pre11-real-worldtick-cruise`; no duplicate test runner.
- Workflow Run #1409 / `52429685216`, source commit `325fa1949adfdeca6d728d8296fdeae369b0a33f24a6c5eef30576502c28f8fb` — pending at report creation.

## Explicit remaining PRE-11 boundaries

- NPC insight, practice and social encounter production services remain unproven in the 1-year/10-year cruise fixture.
- NPC autonomous job search/application remains a separate workflow; RES-07-G only closes the physical Tool evidence handoff.
- AI profile consolidation and real IndexedDB/browser archive restore remain open.
- V503 remains the distinct parent TurnTransaction rollback/recovery unit.

**Status at report creation: IMPLEMENTED; CI pending. PRE-11 remains OPEN.**
