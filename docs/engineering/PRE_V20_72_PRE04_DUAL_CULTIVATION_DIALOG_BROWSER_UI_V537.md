# PRE-04/V537 — DualCultivationSceneDialog Browser UI Acceptance

## Scope and prior work

V496—V499 provide the domain rules, production action path, UI component and settlement projection. V504 covers settlement/TurnTransaction rollback. V536 adds real browser archive rollback for a server-authored scene snapshot. The remaining UI acceptance gap was that `DualCultivationSceneDialog` had only a source-level UI guard, not a real browser mount and interaction test.

## Implementation

- Reuses the existing B01 Chromium/Vite/IndexedDB browser process; no duplicate server or browser harness is added.
- Adds a test-only React mount fixture using the production `DualCultivationSceneDialog`, ECS manager, CharacterStore, InteractionStore and technique effect profile factory.
- Seeds one male protagonist, one eligible female NPC with female-only dual-cultivation main/auxiliary abilities, one male NPC and one ordinary female NPC without a dual-cultivation ability.
- Verifies the actual dialog offers only the eligible female NPC, defaults her active main heart but not the auxiliary ability, rejects a duration above ten years without advancing game time or world version, and leaves interaction targets/mode routing unchanged.
- Cancels and cleans up the test fixture; it does not submit a game action or generate adult scene prose.

## Verification

- `tests/v537-dual-cultivation-dialog-browser-ui.test.mjs` guards that the browser fixture mounts the production component and covers the intended filter/default/error assertions.
- The dedicated browser workflow runs the full B01 suite in real Chromium; the full PRE workflow runs the source guard.

## Remaining PRE-04 boundary

This closes the dialog's browser UI eligibility, defaults, duration-validation and non-mutation acceptance slice. It does not replace V497/V504 settlement tests and does not close legacy scene migration/readback or end-to-end user-facing scene replay after a committed scene.

**Status at 2026-12-30:** IMPLEMENTED / ACTIVE_BRANCH_BROWSER_CI_VERIFIED (Chromium Run #28 `52772329180`) / FULL_PRE_CI_RUNNING (Run #1475; V537 source guard step 184 pending).