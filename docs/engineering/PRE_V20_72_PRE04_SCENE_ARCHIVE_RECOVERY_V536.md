# PRE-04/V536 — Dual-Cultivation Scene Snapshot Archive Recovery

## Scope

V496—V499 already implement the PRE-04 scene rules, UI selection invariants, passive-growth offset and scene-only effect calculations. V497 verifies the production actionHandler world.advance path and V504 verifies the production settlement service under TurnTransaction rollback. The B01 browser recovery test previously exercised a generic StorySegment; it did not carry PRE-04's server-authored `DualCultivationSceneSnapshot` through the real browser/IndexedDB archive rollback boundary.

## Implementation

- Extends the existing B01 Chromium harness; no second browser/Vite/IndexedDB test harness is created.
- Builds a valid scene plan with the production `resolveDualCultivationScenePlan` and pinned `dual-cultivation-scene-v1` ruleset, using one male protagonist and one female NPC with a female-only dual-cultivation ability.
- Appends the resulting `schemaVersion: 1` scene snapshot as `StorySegment.dualCultivationScene` inside a real pending TurnTransaction and flushes IndexedDB.
- Confirms the scene snapshot is present in the durable archive before simulating a browser reload; after startup recovery, confirms the uncommitted segment and scene snapshot are removed together and the archive cursor returns to its pre-turn value.
- Does not alter the dual-mode routing, scene settlement rules, participant eligibility, or the existing UI. No AI-authored scene snapshot is introduced.

## Verification

- `tests/v536-dual-cultivation-scene-archive-recovery.test.mjs` guards that B01 uses the production scene planner, persists the scene snapshot and checks cursor/segment rollback.
- The dedicated PRE browser workflow runs B01 in real Chromium against the production Vite app and IndexedDB; the full PRE workflow runs the source guard.

## Remaining PRE-04 boundary

This closes the PRE-04 scene-snapshot archive rollback slice only. Full browser interaction with `DualCultivationSceneDialog`, legacy scene migration/readback and end-to-end user-facing scene replay remain separate acceptance items. Existing V504 service settlement/rollback is not rebuilt.

**Status at 2026-12-30:** IMPLEMENTED / ACTIVE_BRANCH_BROWSER_CI_VERIFIED (Chromium Run #28 `52772329180`) / FULL_PRE_CI_RUNNING (Run #1475; V536 source guard step 183 pending).