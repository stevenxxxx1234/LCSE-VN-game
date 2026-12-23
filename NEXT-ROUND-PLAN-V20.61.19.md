# Next Round Plan — V20.61.19

## Sole baseline

Use only `VN-Simulator-V20.61.18-Relationship-Pair-Parent-Atomicity-Candidate.zip`. Verify SHA-256, ZIP CRC, duplicate-member count and independent extraction before edits. Re-read this release's audits and all four LCSE technical documents.

## Roadmap position

Remain in V20.61 Relationship Graph authority preparation. Do not start V20.62 GoalContract runtime or introduce RelationId, episode, validFrom/validTo, tombstone, world epoch, Store unification or save migration.

## Priority tasks

1. **Stale-plan and endpoint identity differential tests:** expectedWorldVersion changes between preparation and execution; endpoint rename; same display-name replacement with a different CharacterId; CharacterId mismatch; stale entityVersion; NFKC/name collision. Reuse current guards and fail closed; do not infer identity from display names.
2. **Caller-by-caller nested transaction audit:** verify Story post-commit projection, Cruise parent transaction, NPC genesis/profile, template bootstrap, no-template opening and manual CharacterScreen paths. Confirm only nested partial-write failures abort parent transactions; ordinary preflight rejections retain intended behavior.
3. **Production adapter test seam:** if a minimal deterministic adapter can exercise the actual Store write operations without browser boot, add it; otherwise explicitly retain the in-memory contract-test limitation rather than overclaim.
4. **Event journal semantics:** verify a failed nested pair does not leave a committed `character.update` or `relationship.set` event detached from rolled-back state; preserve parent transaction event status and command-cache recovery semantics.
5. **Relationship reader/write crosswalk:** confirm `RELATIONSHIP_AFFINITY_PROJECTION` remains distinct from `RELATIONSHIP_CHANGED`, and only claim event/readback evidence actually produced by current writers.

## Protected boundaries

No change to Story/Interaction/Cruise rules, affinity formulas/drift, first meeting, marriage/protagonist policy, quick-gift/goodwill, lifecycle/purge/inheritance/new-round/reset, faction payroll/economy, item ownership, combat, AI prompts/adult-content policy or save schema without a separately demonstrated defect and isolated approval.

No Vite troubleshooting or Browser E2E environment rebuild.

## Acceptance

- Run all `test:*` scripts before edits and after edits.
- Test stale world/entity versions and endpoint rename/name reuse against the actual command/writer preconditions.
- Verify parent rollback and event-journal statuses after nested partial failure.
- Keep protected source hashes unchanged except specifically approved relationship paths.
- Independently extract final ZIP and rerun all tests; verify SHA-256, CRC, manifest and no duplicate members.
- Keep real-save/browser/IndexedDB/AI limitations explicit.
