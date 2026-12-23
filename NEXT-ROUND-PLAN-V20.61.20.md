# Next Round Plan — V20.61.20

## Sole baseline

Use only `VN-Simulator-V20.61.19-Relationship-Pair-Identity-Preconditions-Candidate.zip`. Verify SHA-256, ZIP CRC, duplicate-member count and independent extraction before edits. Re-read V20.61.19 audits and all four LCSE technical documents.

## Roadmap position

Remain in V20.61 Relationship Graph authority preparation. Do not start V20.62 GoalContract runtime. Do not introduce RelationId, episode, validFrom/validTo, tombstone, WorldId/epoch, Store unification or save migration.

## Priorities

1. **Production adapter seam feasibility:** determine whether the actual `useCharacterStore` / `useRelationStore` writes can be exercised through a minimal deterministic adapter without browser boot. If that requires broad Store refactoring or mocks that do not execute production logic, stop and document the boundary rather than forcing the seam.
2. **Production pair-writer integration:** if the seam is viable, test exact `syncRelationshipPair()` behavior for both endpoint identities, both entityVersions, world-version conflict, rename, same-name replacement and NFKC collision. Include failures between A/B/Edge/readback writes and verify parent rollback.
3. **Persisted journal fault injection:** if the existing IDB adapter can be substituted narrowly, test journal write-queue failure, parent rollback, pending-event recovery after simulated restart, commit-marker failure demotion and command-cache reconstruction. Do not change event schema.
4. **Reader contract differential tests:** preserve distinct semantics for Character.relationships, RelationEdge.tags, directed affinity, `met`, blank CharacterScreen draft rows and protagonist-exclusive cleanup. No unified read-model replacement.
5. **Evidence limits:** continue distinguishing `FORMAL_RELATION_SET`, `RELATIONSHIP_AFFINITY_PROJECTION`, `CHARACTER_RELATION_FIELD_UPDATE` and non-comparable fields. Do not invent `RELATIONSHIP_CHANGED` event semantics or per-edge history absent an actual writer.

## Protected boundaries

No change to Story/Interaction/Cruise rules, affinity formulas/drift, first meeting, marriage/protagonist policy, quick-gift/goodwill, lifecycle/purge/inheritance/new-round/reset, faction payroll/economy, item ownership, combat, AI prompts/adult-content policy or save schema without a separately demonstrated defect and isolated approval.

No Vite troubleshooting or browser environment rebuild.

## Acceptance

- Run all `test:*` scripts before and after edits.
- Keep production adapter limitations explicit if no narrow seam exists.
- Verify parent rollback and event-journal status/cache behavior under failure injection.
- Compare protected source hashes; only specifically approved relationship paths may differ.
- Independently extract final ZIP and rerun all tests; verify SHA-256, CRC, manifest and no duplicate members.
- Keep real-save/browser/IndexedDB/AI limitations explicit.
