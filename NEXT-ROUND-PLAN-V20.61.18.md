# Next Round Plan — V20.61.18

## Sole baseline

Use only `VN-Simulator-V20.61.17-Relationship-Pair-Readback-Candidate.zip`. Verify SHA-256, ZIP CRC, archive member manifest and independent extraction before edits. Re-read V20.61.17 audits and all four LCSE technical documents.

## Roadmap position

Remain in V20.61 Relationship Graph authority preparation. Do not start V20.62 GoalContract runtime or introduce RelationId, episode, validFrom/validTo, tombstone, world epoch, Store unification or save migration.

## Priority tasks

1. **Production transaction failure injection:** improve the test seam so the actual pair-writer orchestration can be exercised against deterministic Store adapters without requiring browser UI. Verify A write succeeds/B write throws, Edge write throws, readback mismatch, commit barrier failure, rollback failure/recovery-point retention, and retry after rollback. Do not add production-only fault flags.
2. **Stale plan and identity:** differentially test expectedWorldVersion changes, stale Character entityVersion, endpoint rename during preparation, same-name replacement with a different CharacterId, NFKC/name collision and relation edge key reuse. Preserve fail-closed behavior; do not infer endpoint lineage from display names.
3. **Nested transaction semantics:** exercise pair writes inside Cruise/NPC parent transactions; confirm child pair mutations do not commit or snapshot independently and outer rollback restores all children.
4. **Narrative durability:** prove the accepted StorySegment remains committed when post-commit relationship projection fails, including failure during checkpoint commit/discard and retained recovery snapshot cases.
5. **Ingress comparison:** inspect Story, runtime NPC generation, generated candidate hooks, template bootstrap, no-template opening and manual CharacterScreen edits. Keep evidence gating only on AI-derived candidate paths; retain manual/bootstrap contracts.
6. **Dormant cleanup API:** `removeAffinityPair(clearRelationships=false)` has no demonstrated production caller. Recheck call sites, but do not change dormant semantics without a real caller.
7. **Event/readback crosswalk:** preserve distinction between `RELATIONSHIP_AFFINITY_PROJECTION` and `RELATIONSHIP_CHANGED`; only claim event/readback evidence that actual writers and journal records support.

## Protected boundaries

No change to Story/Interaction/Cruise rules, affinity formula/drift, first meeting, marriage policy, protagonist-exclusive behavior, quick-gift/goodwill, lifecycle/purge/inheritance/new-round/reset, faction payroll/economy, item ownership, combat, AI prompts/adult-content policy or save schema without a separately demonstrated defect and isolated approval.

No Vite troubleshooting or Browser E2E environment rebuild.

## Acceptance

- Full `test:*` suite passes before edits and after edits.
- New failure injection reaches actual pair-writer orchestration through deterministic adapters; distinguish contract tests from production-store E2E.
- Stale version, CharacterId/name reuse and nested parent rollback cases pass.
- Protected source hashes remain unchanged except specifically approved relationship writer paths.
- Final ZIP independently extracts and reproduces the suite; CRC, SHA-256, manifest and duplicate-member checks pass.
- Real-save/browser/IndexedDB/AI limitations remain explicit.
