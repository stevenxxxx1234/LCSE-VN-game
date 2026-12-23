# VN Simulator — Next Round Plan V20.61.6

## Baseline

Use only `VN-Simulator-V20.61.5-Relationship-Conflict-Adjudication-Candidate.zip` and verify its SHA-256, CRC, exact-archive file manifest and carried-forward regression results before any edits.

## Stage decision

Remain in V20.61 Relationship Authority preparation. Do not begin V20.62 GoalContract runtime while relationship authority still has dual persistence, no stable RelationId/lineage contract and no authentic legacy-save fixture.

## Work candidates

1. **Real fixture gate:** if a real redacted save becomes available, preserve original SHA-256, source/version and redaction description before parsing. Without it, synthetic-only tests continue.
2. **Complete ingress inventory:** trace every `Character` construction/import path, including template creation, world initialization, simulation NPC generation, faction NPC generation and any save/import adapter; distinguish full payload capability from confirmed field content.
3. **Deletion/rename/purge transaction evidence:** follow `relationship.remove`, character rename, protagonist-exclusive cleanup, NPC purge and world reset through command execution, snapshots, nested writes, event journaling, rollback and Readback. No production writer modification until all invariants and rollback paths are demonstrated.
4. **Reader coverage expansion:** verify every production reader of `relationships`, `affinities`, `tags`, `met` and `sources`; identify whether it depends on Character-side rows, Edge-side tags, direction, row presence or draft UI state.
5. **RelationId/lineage proposal:** define identity root, endpoint CharacterId binding, edge version, validity interval, rename mapping, purge retention, name reuse and reset boundaries. Proposal only; no ID minting or key rewrite.
6. **Property/differential tests:** extend synthetic cases for Unicode/case endpoint ordering, relation rename direction preservation, duplicate relationship rows, tag trimming/normalization differences, orphan-edge cleanup and rollback/replay outcomes.
7. **Proof readiness:** specify what makes a per-edge event or projection snapshot sufficient for Readback; preserve `UNKNOWN`, `CONFLICT` and `OUTCOME_UNKNOWN` without guessing or voting.

## Protected boundary

Do not change Story / Interaction / Cruise mode dispatch, affinity formula, passive drift, first acquaintance, marriage/multipouse, protagonist-exclusive, quick-gift eligibility/goodwill, NPC death/purge, inheritance, protagonist new-round, world reset/time continuation, rename behavior, Faction payroll/economy, item ownership/transfer, combat, AI prompts or adult-content rules. Keep the current RelationEdge key, directions, tags, `met`, sources and save schema unchanged. Do not delete or reconnect dormant `relationshipSync` / `migrateFromCharacters` paths. Do not work on Vite build or browser E2E setup.

## Exit gates

- Every relevant reader, writer and normalizer has source and test evidence.
- No missing event, absent row, blank UI field or source label is silently promoted/downgraded into a world fact.
- RelationId and lifecycle semantics have an explicit reviewed contract before production key changes.
- Transaction/retry/idempotency/rollback/Readback evidence covers nested character and relationship mutations.
- Authentic save compatibility is claimed only after a real fixture passes.
- Final exact extracted ZIP passes the carried-forward regression suite and new targeted tests; protected source diff remains zero.
