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
- Runtime acceptance: real Chromium + Vite + IndexedDB, PRE-stage browser workflow Run #52807334792 on tested branch HEAD `28bf01f194ce08f5998a893300799146bfda839615e0fc4050b4d5f2d4b9b677`.
- The same workflow passed PRE-CORE/V543 validator precision, V537 dialog dispatch contract, V540 salary acceptance, V541 GameCommand registry parity, interrupted-turn browser recovery and SaveBundle export/import.
- The mock narrative passes `assertGeneratedWorldPayload`, `validateEroticTextCompliance` and `validateAndSanitize`; the separate status-card projection uses a distinct safe response.
- Browser assertion verifies one 24h advance, authoritative EP settlement, archive cursor increment, no pending segment, and deep equality of the complete live/archive `DualCultivationSceneSnapshot` after reload.
- Missing optional voice configuration produces a presentation warning only; it does not block the committed narrative, world advance, settlement or archive.
- No production AI provider, Windows desktop, Godot or UE5 runtime is claimed by this unit.

## Status

**CLOSED / REAL_CHROMIUM_CI_VERIFIED.** PRE-04 is closed at the unit level. This does not accept the full PRE-01—PRE-12 stage; remaining PRE units and the final stage release gate are independently required.
