# PRE-11/V529-07 — Character profile baseline and 365-day annual/decade boundaries

## Unit identity and de-duplication

- Unit: `PRE-11/V529-07`.
- Extends the existing `tests/pre11-real-worldtick-cruise.integration.test.mjs` runner and V529-01 production WorldTick integration. No second cruise runner, calendar calculator, profile service, or timeline store is introduced.
- V529-01's previous 360/3,600-day fixture did not represent the existing Character Profile policy's 365-day year. It correctly produced 0/9 annual summaries and no decade summary; the test labels were inaccurate, not the mature 365-day policy.

## Production correction

- `advanceTimeAndWorldCore` now initializes missing `activityTimeline` and `profileMemory` baselines at `worldTimeBeforeAdvance`, before advancing the global clock.
- This prevents first-Tick initialization at +24h from shifting all later annual boundaries and from delaying the first eligible profile consolidation by one day.
- Existing profile memory and timeline data are never overwritten. Only missing fields are initialized, inside the existing `world.advance` authoritative mutation and TurnTransaction boundary.
- `CHARACTER_PROFILE_POLICY_V1.annualPeriodHours = 365 * 24` remains unchanged. Payroll's existing 30-day settlement cadence and all passive-growth, relationship, dual-mode and content rules remain unchanged.

## Acceptance

- The production `handleStoryCruiseAction` path executes exactly 365 and 3,650 daily 24-hour WorldTicks.
- Every Character in the fixture must have a timeline created at hour 0, exactly 1/10 annual summaries and exactly 0/1 decade summaries, respectively.
- Every Character receives an initial profile-memory baseline; the protagonist's profile-update cursor must read back at the one-year/ten-year boundary.
- The existing deterministic AI adapter must observe annual profile-consolidation calls; it does not fabricate world facts or mutate initial profile settings.
- Existing payroll, passive income, passive cultivation, RelationEdge/Character affinity, work attendance, book study, practice, social encounter, insight, archive-adapter and transaction assertions remain in the same test.

## Validation status

- Test: `npm run test:pre11-real-worldtick-cruise`.
- CI: pending on the active engineering branch after integration.
- PRE-11 remains OPEN: autonomous NPC job search/application, actual browser/IndexedDB archive recovery, and other cross-domain long-run coverage are not claimed closed.

**Status: IMPLEMENTED / CI_PENDING for PRE-11/V529-07 only.**
