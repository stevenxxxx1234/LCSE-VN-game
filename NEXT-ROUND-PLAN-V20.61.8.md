# VN Simulator — Next Round Plan V20.61.8

## Baseline

Use only `VN-Simulator-V20.61.7-Relationship-Cardinality-Readiness-Candidate.zip`. Recompute SHA-256/CRC, inspect UTF-8 filenames, extract independently, compare every archive member, audit the previous release delta and rerun all carried-forward tests before making edits.

## Stage decision

Remain in V20.61 Relation Graph authority preparation. Do not switch production authority or start V20.62 GoalContract runtime until relation identity, world namespace, field precedence and real-save compatibility are supported by evidence.

## Main objectives

1. **Resolve world and epoch identity evidence.** Trace World Store state, world initialization/reset, CharacterId generation, save bundle/world IDs and persistence hydration. Determine whether a stable WorldId and reset epoch already exist; otherwise draft a contract without introducing another world ID prematurely. Continue to distinguish `world.reset` from the unlocated protagonist new-round lifecycle.
2. **Complete relation mutation-source matrix.** Enumerate all writes to Character affinity rows, Character relationship rows, RelationEdge tags/met/sources, direct hydration, import, rename, protagonist-exclusive clearing, NPC purge and start-game projection. For each path record origin, command, transaction nesting, journal evidence and rollback/readback limits.
3. **Resolve tag-to-instance cardinality.** Investigate whether multiple free-string tags are coexisting labels on one social association, distinct facts, or content descriptors in each gameplay context. Keep raw strings and do not infer one historical instance per tag. Identify same-type re-entry/edit behavior from UI and write service.
4. **Build differential conflict fixtures.** Synthetic-only cases for Character-side asymmetry, duplicate exact rows, duplicate tags already collapsed in Edge.tags, blank draft rows, tag replacement/removal, same rawType re-entry, reversed endpoint orientation, Unicode name collisions and normalized duplicate names.
5. **Formalize pair lifecycle and event evidence.** Define pair-state changes separately from typed-relation create/update/end. Design bounded Journal supplementation and per-edge before/after hash/tombstone without asserting the existing Journal is complete history.
6. **Review RelationId and migration identity.** Only after 1–5, refine deterministic ID/namespace design, collision handling and idempotency; do not mint IDs or alter production edges.
7. **Real save gate.** If a redacted save is provided, preserve original hash, build/schema version and redaction statement before parsing. Otherwise maintain synthetic-only status and no real-save compatibility claim.

## Protected boundary

Preserve Story / Interaction / Cruise dispatch and all current affinity, acquaintance, marriage/multipouse, protagonist-exclusive, quick gift/goodwill, NPC lifecycle, inheritance, protagonist new-round/reset, rename, Faction economy, item ownership/transfer, combat, prompts and adult-content rules. Keep `RelationEdge` key/shape/directions/tags/met/sources and save schema unchanged. Leave dormant `relationshipSync.ts` and `migrateFromCharacters` unchanged and disconnected. Do not troubleshoot Vite or browser E2E.

## Exit criteria

- World/reset identity conclusions are grounded in live source, not inferred from names or roadmap text.
- Every relation write and reader is registered with transaction and evidence boundary.
- Typed relationship cardinality is justified by actual repeat/edit/remove semantics, or unresolved alternatives remain explicitly open.
- Differential tests cover endpoint and source conflicts without mutating production keys.
- All tests pass on the exact extracted ZIP; prior production TS/TSX files remain unchanged unless a separately justified and approved non-gameplay source change is required.
