# PRE-04/V542 — Production dual-cultivation scene dispatch E2E

- Status: `IMPLEMENTED / REAL_CHROMIUM_CI_VERIFIED / PRE-04_CLOSED`
- Unit: `V542` (single production UI-to-transaction integration slice)
- Workflow: Run #52807334792 / `52807334792`
- Tested branch HEAD: `28bf01f194ce08f5998a893300799146bfda839615e0fc4050b4d5f2d4b9b677`
- Browser: real Chromium + Vite + IndexedDB, not a mocked component or in-memory store.

## Scope and reuse

V542 closes the only remaining PRE-04 integration gap by composing existing units without rebuilding them:

- V496—V499 dual-cultivation scene rules, participant/ability selection and production dialog.
- V497 production `dispatchGameAction` entry and V504 `TurnTransaction` fault/recovery boundary.
- V536 scene archive rollback, V537 production dialog browser UI, V538 complete scene snapshot commit/readback, V539 production cruise recovery.
- V543 canonical/legacy narrative validator precision correction.

No new relationship model, second affinity ledger, separate dual-mode dispatcher, or alternate settlement engine was introduced.

## Browser journey verified

The test mounts the production `DualCultivationSceneDialog`, selects one eligible female NPC, keeps the default main-heart technique, sets one day (24 hours), and clicks the real confirmation button. The production path then:

1. Calls the configured OpenAI-compatible provider through a deterministic local mock endpoint. The narrative payload passes `assertGeneratedWorldPayload`, `validateEroticTextCompliance` and `validateAndSanitize`; the separate status-card projection receives its own safe mock response.
2. Runs production `dispatchGameAction` and the existing interaction-mode action handler.
3. Advances world time exactly once by 24 hours.
4. Executes authoritative dual-cultivation settlement and reads back Character cultivation EP.
5. Commits the TurnTransaction and StoryArchive segment/cursor.
6. Reloads the browser and verifies the complete `DualCultivationSceneSnapshot` is identical in live StorySegment and archived segment.

## Invariants asserted

- Exactly one eligible female NPC participates; the selected female-only dual-cultivation ability remains attached to the scene contribution, not learned by or added to the male protagonist's ordinary skill inventory.
- The protagonist and selected female participant receive the scene-specific EP increment.
- The male NPC and ordinary female NPC without an eligible dual-cultivation ability receive only ordinary world progression, not the scene bonus.
- Ordinary interaction target lists remain unchanged.
- World time advances once by 24 hours; the archive cursor increments once; no pending archive segment remains.
- Refresh restores the same world time, worldVersion, scene snapshot, archive cursor and participant EP values.
- Missing optional voice configuration emits its presentation warning but does not block or roll back the already committed scene, world advance or archive.
- The V543 regression gate, V537 dialog contract, V540 salary acceptance contract, V541 GameCommand registry parity, existing interrupted-turn browser recovery and SaveBundle export/import round-trip all passed in the same workflow.

## Verification result

Run #52807334792 completed successfully. Relevant browser log:

`PRE-04/V542 valid dialog confirmation -> production dispatchGameAction -> world.advance -> authoritative settlement -> archive commit/reload — PASS`

The workflow also passed:

- `PRE-CORE/V543 legacy narrative validator context precision`
- `V537 dual-cultivation dialog dispatch contract guard`
- `V540 PRE-10 salary acceptance contract guard`
- `V541 GameCommand registry parity`
- Real Chromium startup/interrupted-turn recovery
- Real Chromium SaveBundle export/import round-trip

## Acceptance

**PRE-04 is CLOSED at the unit level.** This does not by itself accept the entire PRE-01—PRE-12 stage; full PRE workflow, other open PRE units and release manifest gates remain independently required.
