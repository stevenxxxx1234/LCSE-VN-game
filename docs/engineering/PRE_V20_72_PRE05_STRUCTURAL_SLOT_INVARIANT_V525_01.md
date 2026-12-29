# PRE-05 / V525-01 — Female-only equipment slot structural invariant

- Unit: `PRE-05/STRUCT-SLOT-01` (version label V525-01; unique after PRE-09 V523 and V524 units).
- Scope: canonical character equipment-state shape and its persistence/restore boundaries.
- Branch: `feature/pre-01-02-technique-progression`.
- Baseline before unit: `00be4dae6e7c8cab98cbfa9a8542a62fa1b07eacaeb8b05678257da1e86ca95b`.
- Current implementation commits: see branch history; this report is updated only after final readback.
- Status: CLOSED / CI_VERIFIED for `PRE-05/STRUCT-SLOT-01`; PRE-05 overall is CLOSED by the authoritative PRE-05/R6 audit. Latest regression confirmation: Run #1416 step 33 PASS.

## 1. Confirmed source gap

The prior audit found that `sanitizeAndCalculateStats` merged arbitrary `Character.equipment` keys and sanitized item payloads without validating whether a character was allowed to define `LINGERIE` or `STOCKINGS`. The ECS boundary also accepted arbitrary equipment keys in `addEntity`, `updateComponent`, and `fromJSON`; `toJSON` serialized them. The character Zustand storage hydration calls `ecsManager.fromJSON`, while Undo restore in `turnTransaction.applySnapshot` also calls `ecsManager.fromJSON`. SaveBundle preflight and the turn-snapshot shape contract checked envelope/entity shape but not this gender-aware nested invariant.

This is a real structural gap, not a UI visibility issue.

## 2. Normative rule implemented

- `LINGERIE` and `STOCKINGS` are two distinct female-only slot definitions.
- A female character may structurally define either or both fields. This structural rule is independent of charm qualification and protagonist equip policy.
- For a non-female character, neither key may be an own property of `equipment`. A key with `null` is invalid.
- No automatic deletion or migration of an equipped item is performed. Invalid legacy/import/Undo payloads are rejected fail-closed before ECS replacement; this preserves item data and avoids silent ownership loss.
- Existing equip policy (female NPC, non-protagonist, charm >= 70) and female-only item-use/transfer semantics are unchanged.

## 3. Changes

1. Added `domain/characterEquipmentSlotRules.ts` as the single structural rule, separate from equip eligibility.
2. `stores/useCharacterStore.ts`: `sanitizeAndCalculateStats` now rejects invalid slot keys before derived calculations and ECS write.
3. `services/ecsManager.ts`: `addEntity`, `updateComponent`, `toJSON`, and `fromJSON` all enforce the same invariant. `fromJSON` still builds a replacement map first; an invalid payload throws before the live ECS map is replaced.
4. `domain/saveBundleContract.ts`: SaveBundle character ECS payload preflight checks the nested equipment invariant before import/commit.
5. `services/turnSnapshotContract.ts`: Undo/runtime turn snapshots containing forbidden slot keys fail validation before restore.
6. Added `tests/v525-pre05-female-only-slot-structural-invariant.test.mjs`, package script, and CI workflow step.
7. Extended the existing V367 CharacterStore round-trip integration harness to execute the actual custom Zustand hydration adapter against a crafted IndexedDB payload. A male character with `LINGERIE: null` is rejected, and the pre-existing ECS map is read back unchanged. The integration harness remains the existing V367 test (not duplicated inside V525); it is already part of `npm test` and the PRE workflow.

## 4. Tests and boundary coverage

- Female character with both slot keys (including null-valued fields) is structurally valid; structural existence remains separate from protagonist/charm equip policy.
- Non-female character with no keys is valid; each non-female own key is rejected, including null.
- ECS direct creation rejects a non-female NPC payload; non-female protagonist without slot keys remains valid. ECS direct update rejects and leaves canonical state unchanged.
- ECS restore rejects malformed payload while preserving the pre-existing live entity map; serialization fails closed if an out-of-band mutation bypasses Store/ECS write methods.
- Store sanitizer source wiring is asserted; the extended V367 integration test executes the actual custom Zustand IndexedDB hydration adapter and checks rejection plus pre-existing ECS readback.
- SaveBundle canonicalization rejects a null-valued forbidden key. Source-order regression pins importFullSave validation before save barrier, backup reads and replacement commit.
- TurnSnapshot contract rejects both forbidden slot keys and accepts the female-character positive case. Source-order regression pins Undo snapshot validation before ECS replacement; V372 integration executes the real rollback path, rejects malformed snapshot before ECS/GameStore/WorldStore replacement, retains the restoring checkpoint/lock, then succeeds after repair.
- V526 tests teaching actor preflight/mutate, recipient learning, insight-option exclusion, combat option filtering/stale-selection clearing, and female-only item Equip hiding for non-female owners. Transfer and sale remain available.
- Existing V411 marker/use/equip/transfer and V336—V342 NPC learning/practice/book-study, V496—V498 dual-cultivation scene rules/UI remain in the acceptance matrix.

## 5. Acceptance closure

All acceptance gates for the audited PRE-05 scope are complete:

- CharacterStore IndexedDB hydration rejects the actual canonical LINGERIE enum key for a male character and preserves the pre-existing ECS map (V367 integration).
- SaveBundle canonicalization rejects null-valued forbidden keys; importFullSave validation is pinned before save barrier, backup reads and replacement commit.
- TurnSnapshot contract rejects both canonical female-only keys; real rollback rejects malformed snapshot before ECS/GameStore/WorldStore replacement, retains the restoring checkpoint/lock, and succeeds after the test repairs the snapshot (V372 integration).
- Female-only item marker/use/equip/transfer compatibility, NPC learning/practice/book-study, dual-cultivation scene rules/UI, ability learning/use/equip/teach/combat and insight option gates all pass their existing and new regression tests.
- No generic consumable execution service exists; no consumable mechanic was invented. This is a deliberate scope boundary, not an unclosed implementation gap.
- Existing female-NPC/non-protagonist/charm >= 70 equipment policy, male protagonist role as dedicated dual-cultivation scene counterpart, legacy missing-marker compatibility, and item transfer/sale semantics are preserved.

## 6. Related ability-access and UI closure (V526-01)

The audit found a `teachAbility` bypass: recipient learning eligibility was checked, but the teaching actor's own female-only ability eligibility was not. V526-01 adds `assertDualCultivationAccess` at preflight and in-command mutation. The same unit closes UI affordances: `CharacterScreen` hides male protagonist/male NPC dual-cultivation insight branches, filters combat skill options and clears stale selections; `InventoryScreen` hides Equip for non-female owners of female-only items while leaving transfer/sale paths untouched. V526's focused source-contract suite is `tests/v526-pre05-female-only-ability-teaching-gate.test.mjs`; it is registered in `npm test` and PRE CI. V526 is one consolidated ability/item interaction unit, not parallel duplicate implementations.

## 7. CI evidence, unit closure and deduplication

- GitHub Actions Run #1342 (52348719305) completed successfully on exact HEAD 034cc837694f8988a179e3aeb93138dcf78d6d5b1e5b2da9c171d40e24cdb459.
- 169 workflow steps completed; zero failures and zero cancellations. Full TypeScript check and production build passed.
- The same run passed V367 actual CharacterStore IndexedDB hydration, V525-01 structural slot invariant, V372 actual Undo rejection/recovery integration, V526-01 female-only ability/item UI gate, and all PRE-01—PRE-12 regression gates in this workflow.

Closure registry (do not duplicate):
- V411 = femaleOnly item marker/use/equip/transfer rules.
- PRE-05/STRUCT-SLOT-01 (V525-01) = character equipment slot structure and persistence/restore boundaries.
- PRE-05/ABILITY-INTERACTION-01 (V526-01) = female-only ability actor/recipient and UI interaction gates.
All three are closed; PRE-05 is CLOSED. Do not recreate these units unless a new, separately evidenced bypass is found.


## 8. Latest regression synchronization

- GitHub Actions Run #1416 / `52452976415`, exact source HEAD `acbb291ed5996c24fe97698ced60d470bb7727cf87c1e72ff59da40454ebccbc`: **176/176 steps successful, 0 failures, 0 skipped**.
- Step 33, `Run PRE-05 V525-01 structural female-only equipment slot invariant`, passed on that exact HEAD. The broader full-lifecycle closure remains the R6 evidence recorded in the PRE-05 audit (Run #1342); this newer run is regression confirmation, not a new or duplicate PRE-05 unit.
- The V525-01 and V526-01 closure registry remains unchanged. Do not reopen or duplicate PRE-05 without a separately evidenced new bypass.
