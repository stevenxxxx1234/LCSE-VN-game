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

## 5. Remaining acceptance work (PRE-05 stays OPEN)

- Run #1337 must execute the V367 actual CharacterStore hydration integration on the latest test HEAD and complete the full PRE workflow with no failures.
- The SaveBundle path has actual canonicalization rejection plus a source-order assertion that import validation precedes all backup/barrier/replacement work; no standalone mocked importFullSave mutation harness was added because the production preflight boundary is explicit and the invalid bundle is rejected before the dynamic import/write path.
- The Undo path has both direct contract rejection and real TurnTransaction rollback rejection/retry integration.
- Preserve existing female-NPC/non-protagonist/charm >= 70 equipment policy, male protagonist role as the dedicated dual-cultivation scene counterpart, legacy femaleOnly missing-marker compatibility, and item transfer/sale semantics.

## 6. Related ability-access and UI closure (V526-01)

The audit found a `teachAbility` bypass: recipient learning eligibility was checked, but the teaching actor's own female-only ability eligibility was not. V526-01 adds `assertDualCultivationAccess` at preflight and in-command mutation. The same unit closes UI affordances: `CharacterScreen` hides male protagonist/male NPC dual-cultivation insight branches, filters combat skill options and clears stale selections; `InventoryScreen` hides Equip for non-female owners of female-only items while leaving transfer/sale paths untouched. V526's focused source-contract suite is `tests/v526-pre05-female-only-ability-teaching-gate.test.mjs`; it is registered in `npm test` and PRE CI. V526 is one consolidated ability/item interaction unit, not parallel duplicate implementations.

## 7. CI evidence, unit closure and deduplication

- GitHub Actions Run #1336 (52345935748) completed successfully on HEAD 3151cd7203dbd05bef49447c103c7907ad4ef66cd603af0a9ae6460f4d6d459e: TypeScript check, production build, 168 steps, zero failures/cancellations. V525 structural, V372 Undo integration and V526 ability/item UI steps passed.
- Run #1336 did not include the modified V367 hydration integration step; the workflow was corrected in commit e1310883a6750822c87766940541534486e7bdb4be4e04dcc041685505df532f and Run #1337 is pending. Therefore no PRE-05 closure is claimed yet.

Closure registry (do not duplicate): V411 = femaleOnly item marker/use/equip/transfer rules; PRE-05/STRUCT-SLOT-01 (V525-01) = character equipment slot structure and persistence/restore boundaries; PRE-05/ABILITY-INTERACTION-01 (V526-01) = female-only ability actor/recipient and UI interaction gates. These units are distinct and must not be re-created in parallel.
