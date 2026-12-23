# Next Round Plan — V20.61.21

## Sole baseline

Use only `VN-Simulator-V20.61.20-Relationship-Reader-Contract-Candidate.zip`. Verify SHA-256, ZIP CRC, duplicate-member count and independent extraction before edits. Re-read V20.61.20 audits and the four LCSE technical documents.

## Roadmap position

Remain in V20.61 Relationship Graph authority preparation. Do not start V20.62 GoalContract runtime. No RelationId, episode, validFrom/validTo, tombstone, WorldId/epoch, Store unification or save migration.

## Priorities

1. **Event journal persistence failure path:** inspect `domainEventJournal` queue + `persistentStorage.idbStorage` + `turnTransaction` commit/rollback ordering. Determine whether a real IndexedDB implementation can be fault-injected in a bounded environment. Test queue rejection, pending-event durability, commit marker failure, rollback status persistence and restart reconciliation only where the actual adapter is exercised.
2. **Adapter boundary:** if browser IndexedDB is unavailable, do not refactor Store initialization or claim production integration. A deterministic adapter contract is acceptable only when its limitations are explicit.
3. **Rename/re-key lifecycle audit:** trace `character.rename` through ECS name index, RelationEdge re-key, Character relationship/affinity projections, UI readers and save/snapshot restoration. Confirm identity and directed values survive lexical endpoint ordering changes. Do not alter the name-keyed edge schema.
4. **Regression:** keep V291–V295 tests; add only differential cases not already covered. Run all `test:*` scripts before and after.

## Protected boundaries

No change to Story/Interaction/Cruise rules, affinity formulas/drift, first meeting, marriage/protagonist policy, quick-gift/goodwill, lifecycle/purge/inheritance/new-round/reset, faction payroll/economy, item ownership, combat, AI prompts/adult-content policy or save schema without a separately demonstrated defect and isolated approval.

No Vite troubleshooting or browser environment rebuild.

## Acceptance

- Verify previous ZIP integrity and re-run all `test:*` scripts before edits.
- Test the actual journal/persistence boundary if available; otherwise state the exact simulation boundary.
- Audit rename/re-key call chain and directed affinity preservation.
- Compare protected source hashes; only approved relationship/journal paths may differ.
- Re-run all `test:*` scripts after edits and on an independently extracted final ZIP.
- Verify final SHA-256, CRC, manifest, no duplicate members and all archive hashes.
- Keep real-save/browser/IndexedDB/AI limitations explicit.
