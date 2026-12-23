# VN Simulator — Next Round Plan V20.61.7

## Baseline

Use only `VN-Simulator-V20.61.6-Relationship-Lifecycle-Authority-Readiness-Candidate.zip`. Recompute its SHA-256/CRC, extract independently, audit every source delta and rerun the carried-forward tests before new edits.

## Stage decision

Remain in V20.61 Relationship Authority preparation. Do not start the V20.62 GoalContract runtime or switch production authority while dual persistence and identity/cardinality questions remain unresolved.

## Main objectives

1. **Resolve the core relation cardinality decision.** Build a decision matrix comparing `PairAggregate`, `TypedRelation`, and a two-layer `Pair/Relation` design against every existing reader/writer: directed affinity, tags, `met`, `sources`, marriage, romance, kinship, friendship, spouse teaching, quick gift, Character panels and Social Graph. Do not select a model based on architectural preference alone; map every current behavior and migration loss risk.
2. **Establish type semantics without changing live tags.** Inventory the actual free-string tag values and their read predicates; classify which are exclusive, repeatable, directional, temporal or merely descriptive. Preserve current gender-specific marriage rules and protagonist-exclusive semantics.
3. **Close lifecycle identity boundaries.** Search the full runtime for a concrete protagonist-new-round caller and document its intended persistence behavior. Separately define candidate `WorldId/ResetEpoch` allocation, reset, new-game and old-history retention; keep unknown cases unresolved.
4. **Define a compatibility-safe endpoint normalizer.** Compare default JS sort, localeCompare, delimiter escaping and Unicode normalization against existing save keys. Specify versioned deterministic ordering and endpoint-ID direction remapping, but do not modify production key code without authentic saves and differential compatibility evidence.
5. **Strengthen synthetic migration properties.** Include relation duplicate rows, duplicate tags, blank draft state, same-name different IDs, two-way direction reversal, endpoint swap, rename into key collision, reset/purge/recreate, orphan cleanup, idempotency replay, partial commit, rollback and `OUTCOME_UNKNOWN`.
6. **Improve per-edge proof design.** Define before/after state hash, tombstone, causation/provenance and projection consistency with transaction idempotency; make clear how a 20,000-event bounded journal can be supplemented without misrepresenting it as a complete history.
7. **Real save gate.** If a redacted save is supplied, hash and preserve provenance/version/redaction metadata before parsing. Without a real fixture, continue synthetic-only and make no compatibility claim.

## Protected boundary

Keep all current two-mode dispatch and gameplay rules intact, including shared Story/Interaction/Cruise affinity, passive drift, first acquaintance, marriage/multipouse, protagonist-exclusive, quick gift/goodwill, NPC death/purge/inheritance, protagonist new-round, reset/time continuation, rename, Faction payroll/economy, item ownership/transfer, combat, AI prompt and adult content. Keep current RelationEdge key/shape, directions, tags, met, sources and save schema unchanged. Leave `relationshipSync.ts` and `migrateFromCharacters` present and disconnected. Do not troubleshoot Vite or build browser E2E infrastructure.

## Exit criteria

- Every relation type and reader is traced to its exact existing semantics.
- A selected Pair/Relation cardinality proposal has explicit no-loss/migration conflict cases, or unresolved alternatives are clearly retained.
- New-round and world-reset behaviors have source evidence and remain distinct.
- Direction remapping and normalizer behavior are property-tested without production key mutation.
- All existing tests and new tests pass on the exact extracted final ZIP; protected existing production source diff remains zero.
