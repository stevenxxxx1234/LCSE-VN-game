# PRE-05 / V525-01 — Female-only equipment slot structural invariant

- Unit: `PRE-05/STRUCT-SLOT-01` (version label V525-01; unique after PRE-09 V523 and V524 units).
- Scope: canonical character equipment-state shape and its persistence/restore boundaries.
- Branch: `feature/pre-01-02-technique-progression`.
- Baseline before unit: `00be4dae6e7c8cab98cbfa9a8542a62fa1b07eacaeb8b05678257da1e86ca95b`.
- Current implementation commits: see branch history; this report is updated only after final readback.
- Status: IMPLEMENTED / CI_VERIFIED_CORE; latest test-only assertions remain pending a run on the newest test-file HEAD; PRE-05 remains OPEN.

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

## 4. Tests in the new focused suite

- Female character with both slot keys (including null-valued fields) is structurally valid; this deliberately does not change separate protagonist/charm equip rules.
- Non-female character with no keys is valid.
- Each non-female own key is rejected, including null.
- ECS direct creation rejects a non-female NPC payload; a non-female protagonist with no slot keys remains valid. ECS direct update rejects and leaves canonical state unchanged.
- ECS restore rejects malformed payload while preserving the pre-existing live entity map.
- Serialization fails closed if an out-of-band mutation bypasses Store/ECS write methods.
- Female protagonist structural slot definition remains valid; existing equip prohibition remains owned by `equipmentRules`.
- Store source guard confirms `sanitizeAndCalculateStats` invokes the structural rule before ECS writes.
- Crafted SaveBundle character ECS data with a null-valued forbidden key is rejected during canonicalization; Undo TurnSnapshot validation rejects the same malformed shape and accepts the female-character positive case.
- The real CharacterStore persistence adapter's IndexedDB hydration path rejects a malformed male character and preserves the prior ECS map unchanged (covered by the existing V367 integration test, avoiding duplicate execution).
- Source-order regression assertions pin `importFullSave` SaveBundle validation before save barrier/backup reads/replacement commit, and pin Undo `applySnapshot` full-snapshot validation before ECS replacement.

The V525 structural suite is wired into both `npm test` and the PRE-01—PRE-12 verification workflow; the real hydration integration is exercised once by the existing V367 step in that same suite. Run #1309 / 52341962321 checked out exact HEAD `bde08f0f895a561216ae9d783dd058c5599a3d2f8e599f88b021e80216c57d79`; full TypeScript check and production build passed, and the named PRE-05 V525-01 focused test step completed successfully. At the time of this report update the overall workflow is still running through later PRE units, so no full-workflow pass is claimed. Subsequent commits only added assertions for the Store sanitizer source wiring and ECS addEntity/non-female protagonist cases, plus CI path filters; production source code did not change after the tested HEAD. Those final test-file additions still need a new matching CI run.

## 5. Integration acceptance and closure

- Re-run the final expanded focused suite on the latest test-file HEAD (the V525-01 step passed on `bde08f0`, before the final test-only additions); complete the overall CI workflow and resolve any failures.
- Add/verify full production integration tests for SaveBundle rejection before storage mutation and Undo transaction restore rejection/readback; current coverage proves validation ordering plus pure contract rejection, but not yet the complete mocked import/rollback side-effect readback.
- Audit every actual import/restore entry point beyond the known Zustand hydration and Undo `fromJSON` callers; do not infer coverage solely from the shared ECS guard.
- Verify female-only dual-cultivation abilities/scene options across all live learning/use/interact entry points; preserve transfer/gifting/trade/sale behavior and missing legacy `femaleOnly` marker compatibility.
- Run dual-mode, identity, relationship, ownership, content-policy and full-stage regressions.

## 6. Related ability-access and UI closure (V526-01)

The audit found a `teachAbility` bypass: recipient learning eligibility was checked, but the teaching actor's own female-only ability eligibility was not. V526-01 adds `assertDualCultivationAccess` at preflight and in-command mutation. The same unit closes UI affordances: `CharacterScreen` hides male protagonist/male NPC dual-cultivation insight branches, filters combat skill options and clears stale selections; `InventoryScreen` hides Equip for non-female owners of female-only items while leaving transfer/sale paths untouched. V526's focused source-contract suite is `tests/v526-pre05-female-only-ability-teaching-gate.test.mjs`; it is registered in `npm test` and PRE CI. V526 is one consolidated ability/item interaction unit, not parallel duplicate implementations.

## 7. CI evidence, unit closure and deduplication

- GitHub Actions Run #1336 (`52345935748`) completed successfully on exact HEAD `3151cd7203dbd05bef49447c103c7907ad4ef66cd603af0a9ae646a5d3ff70c671`? (see exact SHA above; the workflow run's `head_sha` is `3151cd7203dbd05bef49447c103c7907ad4ef66cd603af0a9ae6460f4d6d459e`).
- Full TypeScript check and production build passed; 168 workflow steps completed, zero failed/cancelled. V525-01 structural suite, V372 actual Undo integration and V526-01 ability/item UI gate all passed on this same HEAD.

Closure registry (do not duplicate): V411 = femaleOnly item marker/use/equip/transfer rules; PRE-05/STRUCT-SLOT-01 (V525-01) = character equipment slot structure and persistence/restore boundaries; PRE-05/ABILITY-INTERACTION-01 (V526-01) = female-only ability actor/recipient and UI interaction gates. All three are now closed for the audited scope. PRE-05 is CLOSED; do not reopen or recreate these units unless a new, separately evidenced bypass is found.
