# Next Round Plan — V20.61.16

## Sole baseline

Use only `VN-Simulator-V20.61.15-Relationship-Evidence-Gating-Candidate.zip` (release ZIP SHA-256 is recorded in the adjacent `.sha256` file) and verify its SHA-256, ZIP CRC, archive member manifest and previous acceptance records before any edits. V20.61.15 completed all 95/95 `test:*` scripts across five isolated independent extractions; rerun the entire suite after each next-round edit set. Do not revert to V20.51.0 or silently substitute another candidate.

## Roadmap position

Remain in V20.61 Relation Graph authority preparation. Do not start V20.62 GoalContract runtime until pair identity, type semantics, candidate evidence, transaction/readback and legacy-save compatibility meet the V20.61 exit gates.

## Priorities

1. Review V20.61.15 evidence-gating false-positive/false-negative cases against actual accepted StorySegment and NPC-generation payloads. Keep the lexical classifier explicitly bounded; do not describe it as semantic proof.
2. Add differential/property cases for nested quotation, reported speech after a claim, mixed clauses, Chinese and English denial, correction clauses, historical-but-still-current relationships, same-pair opposite statements, and pronoun-only contradictions. Unknown identity or scope must remain UNKNOWN/DEFERRED.
3. Audit the relationship proposal ingress matrix again: confirmed template bootstrap, no-template initial opening, Story, NPC generation and player edit. Verify which paths are AI candidates versus confirmed input and ensure the common authoritative pair writer still enforces the 32-label and marriage constraints.
4. Test pair-batch commit/readback under expectedWorldVersion changes, stale Character snapshot, injected error between projection writes, and nested Cruise transaction rollback. One pair must be all-or-none; other pairs remain independent only where the outer orchestration boundary permits it.
5. Verify Story text commit is not rolled back by a later independent relationship projection failure. Preserve the existing post-commit boundary and diagnostic behavior.
6. Continue the stale name-keyed Edge investigation. Never infer endpoint lineage without CharacterId/alias evidence.
7. Recheck `removeAffinityPair(clearRelationships=false)` call sites. It remains dormant unless a real production caller is demonstrated; do not change its semantics speculatively.
8. Expand read-only event / Readback crosswalk while keeping `RELATIONSHIP_AFFINITY_PROJECTION` distinct from `RELATIONSHIP_CHANGED`. Do not claim per-edge historical proof from command summaries.

## Protected boundaries

No change to Story / Interaction / Cruise, affinity formulas or drift eligibility, first meeting, male polygyny / female one-spouse policy, protagonist-exclusive behavior, quick-gift/goodwill, Character lifecycle, world reset, faction payroll, item ownership, combat, AI prompts/adult-content policy or Save schema without a separately demonstrated defect and targeted approval.

No RelationId, episode, validFrom/validTo, tombstone, world/epoch identifier, save migration or Store unification until authentic legacy-save fixtures and rollback/readback proof exist. No Vite or Browser E2E setup work.

## Acceptance

- Full existing `test:*` suite and all new focused tests pass on the working tree.
- Exact final ZIP independently extracts and reproduces the suite.
- Evidence classifier is validated against both known ambiguity cases and non-ambiguous false positives.
- Pair batch transaction/readback and marriage behavior are differentially verified.
- Changed paths, protected file hashes, syntax diagnostics, ZIP CRC, SHA-256 and archive manifest are recorded.
- Real old-save, browser, IndexedDB crash recovery and full semantic interpretation limitations remain explicitly stated.
