# PRE-04/V542 — Valid dual-cultivation scene dispatch, settlement and archive E2E

## Purpose

Close the remaining PRE-04 integration seam between the production dual-cultivation dialog and the already-tested authoritative scene settlement/transaction/archive mechanisms. V496–V504 and V536–V539 remain the existing source units; this is one end-to-end browser acceptance slice, not a replacement implementation.

## Production path exercised

1. Mount the real `DualCultivationSceneDialog` with a male protagonist, one eligible female NPC, one male NPC, and one ordinary female NPC.
2. Intercept the configured OpenAI-compatible test endpoint in Chromium. The mock returns a deterministic, policy-compliant narrative response; no external AI provider or network dependency is used.
3. Confirm a valid one-day scene through the real dialog. The component must submit `mode: 'erotic'`, `source: 'erotic-panel-action'`, selected target names and `dualCultivationScene` to `dispatchGameAction`.
4. Exercise production narrative validation, scene snapshot construction, `world.advance`, `settleCommittedDualCultivationScene`, authoritative Character writes, TurnTransaction commit and append-only StoryArchive activation.
5. Reload the browser and verify GameStore time/worldVersion, the exact full DualCultivationSceneSnapshot, archive cursor/segment and settled EP values.

## Invariants

- Only the eligible female NPC with a female-only dual-cultivation ability can participate.
- The male NPC and ordinary female NPC are not added to the scene and receive no dual-cultivation scene bonus.
- The active female main heart is selected by default; the auxiliary technique remains unselected unless the player explicitly opts in.
- The scene remains in erotic/interaction mode and cannot leak into ordinary story mode.
- The exact snapshot attached to GameStore must deep-match the committed StoryArchive snapshot after reload.
- Settlement is performed only by the authoritative service inside the turn transaction; AI narrative output cannot mutate EP, relationships, membership, money or other world facts.
- Existing mode selectors and interaction targets are preserved.

## Verification

- Static contract guard: `npm run test:v542-dual-cultivation-scene-dispatch-e2e`.
- Runtime acceptance: PRE-stage Chromium workflow runs V542 contract guard and `tests/browser/prestage-turn-recovery.mjs` with a deterministic intercepted provider.
- No production AI provider, Windows desktop, Godot or UE5 runtime is claimed by this unit.

## Status

IMPLEMENTED / BROWSER_CI_PENDING. This unit is on work branch `work/pre-v20.72-pre04-scene-e2e-r1`; merge to the active branch only after the dedicated Chromium workflow succeeds. PRE-04 is not closed until the valid dispatch, settlement, archive commit and reload assertions all pass.
