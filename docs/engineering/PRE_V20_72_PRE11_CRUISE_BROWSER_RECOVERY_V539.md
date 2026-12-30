# PRE-11/V539 — Production cruise Tick browser interruption recovery

## Scope and non-duplication

V539 extends the existing PRE-STAGE/BROWSER-01 Chromium + IndexedDB harness. It does not create a second browser app, TurnTransaction implementation, archive repository, or simulated world clock. It covers the remaining PRE-11 browser boundary that B01 did not: an actual production daily `world.advance` Tick executed through the existing cruise planner while an outer cruise TurnTransaction is still pending.

## Production path exercised

- Begin the existing `TurnTransaction('cruise')` and queue one pending StorySegment exactly as `handleStoryCruiseAction` does before its daily Tick loop.
- Use production `planStoryCruiseTickSlices(48)` and `executeStoryCruiseTickPlan`.
- The first 24-hour slice invokes production `advanceTimeAndWorld` with the stable cruise command ID and narrative world-event generation disabled; no AI text is required for this mechanical recovery test.
- Simulate browser loss before the second slice, after the first authoritative Tick has changed game time, world version and WorldTickRuntime, while the StorySegment remains pending and the outer transaction remains uncommitted.
- Flush IndexedDB writes, reload Chromium, and verify the existing startup recovery restores game time, world version, WorldTickRuntime, archive cursor, pending StorySegment, TurnHistory snapshot and cruise flag to the pre-cruise snapshot.

## Invariants preserved

- The production cruise plan remains bounded to at most 24 hours per Tick; 48 hours yields two ordered daily slices.
- The existing outer TurnTransaction remains the sole rollback owner. No per-slice transaction, alternate save store, or new mutation path is introduced.
- The queued StorySegment is not appended to the immutable archive until the enclosing cruise transaction commits.
- V500/V501/V503 production cruise rules, idempotent command keys, stop-on-failure behavior, and all NPC/relationship/world rules remain unchanged.
- This test deliberately does not claim AI narrative generation, complete NPC hiring/employment/production, or V20.72.0/V20.74.0 features.

## Verification

- Executed by `.github/workflows/prestage-browser-acceptance.yml` in real headless Chromium with the production IndexedDB database.
- Work-branch Run #15 (`52765471178`, commit `8760de8...`) passed the production cruise Tick interruption/recovery assertions; Run #16 (`52765765193`, commit `3d6401c...`) passed again with the V538 exact snapshot readback hardening.
- Shares the existing B01 recovery harness and browser workflow; no duplicate harness or second transaction simulator.

**Status at 2026-12-30:** ACTIVE_BRANCH_BROWSER_CI_VERIFIED (Chromium Run #28 `52772329180`, real production 24h WorldTick + interrupted cruise TurnTransaction recovery) / FULL_PRE_CI_RUNNING (Run #1475; long-span V529-01 step 140 currently running).