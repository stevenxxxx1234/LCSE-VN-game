# PRE-11/V529-02 — Real NPC work-attendance service in 1-year / 10-year cruise

## Unit boundary

This is a distinct PRE-11 integration unit. It extends V529-01's real production WorldTick long-span acceptance by replacing the `abilityService` work-attendance adapter with the production `executeNpcWorkShiftDuringWorldTick` implementation. It does not duplicate V344's single-shift rule coverage, V345's work-attendance transaction regression, V529-01's cruise orchestration, or V503's TurnTransaction recovery coverage.

## Production paths exercised

- `handleStoryCruiseAction`
- `executeStoryCruiseTickPlan`
- `advanceTimeAndWorld` / `advanceTimeAndWorldCore`
- `resolveNpcWorkShiftContract` / `validateNpcWorkShiftContract`
- `executeNpcWorkShiftDuringWorldTick`
- `updateCharacterSkills`, activity-timeline append and NPC-memory readback

The test compiles and loads the production `services/abilityService.ts` bundle. The action handler, cruise planner and WorldTick code are production code. Store/ECS, authoritative-mutation/TurnTransaction and archive boundaries remain deterministic test adapters; this is not a real-browser or IndexedDB test.

## Fixture contract

- One female NPC has one active Profession employment contract, one catalog-valid linked `life_profession` skill (`制造与工艺`), and a valid daily weekly-schedule block at the NPC's current location.
- The NPC receives one scheduled work-attendance opportunity per daily WorldTick.
- The service must create a distinct contract/shift identity, append one recorded attendance event and one NPC memory, and pass final authoritative readback.
- The service must not infer production output, service delivery, contribution hours, sales or wages from attendance. Monthly payroll remains a separate existing system.

## Verified results

| Run | Daily WorldTicks | Production work-service invocations | Unique attendance receipts |
|---|---:|---:|---:|
| 360-day game year | 360 | 360 | 360 |
| 3,600-day / 10-game-year span | 3,600 | 3,600 | 3,600 |

The 3,600-day integration also retained V529-01's salary, income, cultivation and authoritative relationship readbacks. Work-attendance execution did not replace or alter the independent monthly salary settlement path.

## Explicit remaining PRE-11 boundaries

- This closes **NPC work-shift attendance evidence only**. It does not validate real production output, work-service delivery, inventory/material consumption, market sale, contribution/service-hour accrual or NPC autonomous job search/application.
- NPC social encounters, practice, insight and book-study actions remain separate service paths and are not proven by this work-attendance fixture.
- AI profile calls remain 0 in this fixture; followed-NPC profile consolidation is not covered.
- Archive persistence is still an adapter, not real IndexedDB; browser save/reload and cross-store archive recovery remain open.
- The full transaction wrapper is still a deterministic adapter here; V503 remains the separate real TurnTransaction rollback/recovery unit.
- Calendar semantics are an intentional dual convention: Story Cruise/GameScreen use a simplified 360-day game-calendar year; `CHARACTER_PROFILE_POLICY_V1` and lifespan progression use a 365-day framework year. Therefore 3,600 days are ten game-calendar years but only nine complete framework-year periods, so 9 annual / 0 decade summaries are expected. V332 verifies 10 annual / 1 decade summary at 10 × 365 days. Do not alter either mature policy without an explicit requirement; a game-calendar decade summary, if later required, must be a distinct summary kind.

## Validation

- Test: `tests/pre11-real-worldtick-cruise.integration.test.mjs`
- Targeted workflow step: Run #1400 (ID `52417597682`), step 136 — PASS.
- Full workflow: Run #1400 — **176/176 steps successful, 0 failures, 0 skipped**.
- Exact test commit: `95208fa168ebb8d662c78a295e97fb8d005aa51afc759e3960448ed87619b8f5`.

**Status: CLOSED / CI_VERIFIED for PRE-11/V529-02 only. PRE-11 remains OPEN.**
