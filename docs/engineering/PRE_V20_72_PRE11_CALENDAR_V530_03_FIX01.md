# PRE-11/V530-03-FIX01 — Calendar dependency integration harness and CI coverage

Date: 2026-12-30

## Triggering evidence

GitHub Actions Run #1444 (52655491693) reached and passed the PRE-05 V525-01 structural slot invariant test. It then failed at the existing V372 turn/archive transaction integration test with `Cannot find module './gameClockRules'`.

The cause is local to the V372 test harness: it transpiles `domain/storyCruiseRules.ts` directly with `typescript.transpileModule`, then executes the generated CommonJS module without compiling its newly added relative dependency. The production build and TypeScript typecheck had already passed; the production `domain/gameClockRules.ts` source exists and exports the required ruleset.

## Change

- The V372 harness now transpiles and executes the real `domain/gameClockRules.ts` module before loading `storyCruiseRules.ts`.
- During the isolated `storyCruiseRules.ts` compilation only, the harness resolves `./gameClockRules` to that real compiled module's exports. The temporary loader override is restored immediately.
- The test asserts `GAME_CALENDAR_RULESET_V1.daysPerYear === 360` before using the Cruise planner, so it cannot silently substitute a hard-coded test fixture.
- The PRE workflow explicitly executes the existing `test:v332-character-profile-timeline` contract after V372, and its path filter now includes the calendar/timeline/policy source files and V332 test.

## Preserved behavior

No production runtime code, game clock progression, 360-day/365-day migration policy, Cruise tick slice, NPC scheduler, age/lifespan rule, payroll, relationship, dual-mode behavior or content policy is changed by this harness fix.

## Acceptance

- V372 compiles and loads the actual calendar dependency and then passes its existing transaction/archive/Undo recovery scenarios.
- V332 passes new-timeline 360-day cadence and legacy timeline 365-day cadence/malformed-value guards.
- Full PRE workflow completes under the existing 120-minute budget.

Status: IMPLEMENTED / CI_PENDING. Run #1444 failure was a reproducible missing dependency in the test harness; this fix is not CI_VERIFIED until a subsequent full workflow succeeds.