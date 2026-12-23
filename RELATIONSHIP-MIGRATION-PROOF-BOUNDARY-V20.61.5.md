# Relationship Migration Proof Boundary — V20.61.5

## Non-executable proof model

This round introduces `classifySyntheticMigrationProofEvidence()` strictly as a pure classifier over caller-supplied synthetic evidence. It cannot call migration code, mutate Stores, create commands, write files, mint identifiers or set a committed state.

| Synthetic evidence | Classification | Commit claim allowed |
|---|---|---|
| No execution attempt | `NOT_EXECUTED` | No |
| Execution attempted, no Readback | `OUTCOME_UNKNOWN` | No |
| Target state observed | `APPLIED_CANDIDATE_NOT_COMMITTED` | No |
| Source state still observed | `SOURCE_STATE_STILL_OBSERVED` | No |
| Other state observed | `READBACK_MISMATCH` | No |
| Rollback attempted and source state read back | `ROLLBACK_STATE_READBACK_MATCHES_SOURCE` | No |
| Rollback attempted but source state not proven | `ROLLBACK_UNVERIFIED` or `OUTCOME_UNKNOWN` | No |

Even a target-state Readback only classifies an applied candidate. It does not prove that the enclosing durable transaction, journal, invariants, idempotency record and recovery boundary all committed correctly.

## Missing proof items

- Authentic, redacted, byte-frozen legacy save fixture with provenance, game version, redaction log and original SHA-256.
- RelationId/lineage policy across rename, name reuse, NPC purge, protagonist new-round and world reset.
- Exact per-edge before/after/delete evidence or a separately proven event/projection reconstruction method.
- Transaction-level idempotency, rollback, retry, Readback and crash-recovery tests tied to a real fixture.
- Signed field-level conflict decisions for directions, labels, `met`/row presence and source/provenance.

Until these are established, real save compatibility, production migration and authority cutover remain unapproved.
