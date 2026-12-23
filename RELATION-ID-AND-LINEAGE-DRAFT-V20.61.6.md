# RelationId and Lineage Draft — V20.61.6

**DRAFT_NOT_EXECUTABLE**

This is a design proposal only. It does not mint IDs, change `RelationEdge`, add a production store, alter save data, or authorize migration.

## Current representation mismatch

The current `RelationEdge` is a pair aggregate keyed by sorted display names. One edge contains two directed affinity values, multiple tags, `met`, and `sources`. The target architecture documents instead describe a typed relationship object with one relation type, explicit endpoint structure IDs, direction, status, validity interval, event origin and version. These models are not a natural one-to-one mapping.

A stable `RelationId` cannot be safely assigned until the model decides whether the identity belongs to:

1. the undirected Character pair aggregate;
2. each individual typed relation fact; or
3. a two-layer model where a pair groups one or more typed relation instances while directed affinities have their own pair-level semantics.

No option is selected by this draft.

## Candidate invariants

- Relation endpoints bind to stable `CharacterId`, never to display names.
- The identity namespace must include a proven `WorldId` and reset generation/epoch (or a demonstrably equivalent root).
- `aToB` and `bToA` are attached to endpoint IDs. Reordering a display-name key must remap values by endpoint identity, not copy the old slots.
- Rename can preserve endpoint identity only where both CharacterIds and world epoch are proven unchanged; it does not by itself prove every typed relationship instance remained semantically unchanged.
- Permanent purge ends the active relationship lineage for the purged identity and requires an explicit per-relation tombstone. Death without purge does not.
- Reusing a display name after purge does not restore the purged CharacterId or its relationship lineage.
- `sources` labels are not `sourceEventId`, causation, correlation or full provenance. `met` is not a historical acquaintance event.
- `validFrom`, `validTo`, status, relation version and provenance are never reconstructed from missing logs or a current UI projection without evidence.

## Comparator compatibility issue

Current Store key creation and rename use JavaScript default string sorting; projection pair assembly uses `localeCompare`. For some Unicode/case labels these orderings differ. This is a source-confirmed compatibility risk, not authorization to change keys. Any later normalizer must define its exact collation, version it, remap directed values by endpoint ID and include legacy-save/differential tests before deployment.

## Existing behavior not to reinterpret

`normalizeAffinityRecords` intentionally collapses duplicate rows for one target using last-row-wins because that matches the old projection ordering. This rule is scoped to one legacy array normalization. It is not a general precedence policy for the separate Character and Relation stores. Blank relationship editor rows, exact string tag semantics, and the current projection trimming/deduplication are also left unchanged.

## Open decisions before implementation

- Pair aggregate vs one ID per typed relation vs two-layer Pair/Relation model.
- How new typed relation cardinality relates to current tag arrays and to shared directed affinity values.
- Which relation predicates are exclusive, repeatable, time-bounded, directional or re-enterable; preserve the currently implemented marriage and protagonist-exclusive rules.
- WorldId/resetEpoch allocation and whether historical relations survive a world reset.
- Actual protagonist new-round caller/semantics; it must remain distinct from `world.reset`.
- Whether ending and later recreating a relation creates a new RelationId or a new version.
- Mapping of duplicate tags, blank drafts and current UI edit state into typed relations.
- Real historical save format and migration compatibility.

## Explicit prohibitions

Do not mint RelationIds, rewrite edge keys, change save schema, normalize names globally, swap directions in production, auto-delete duplicate/blank rows, reconnect dormant migration paths, or change gameplay rules until the above decisions are reviewed and approved.
