# Relationship Readback Proof Contract — V20.61.6

## Current status

Current production transaction barriers provide cross-store snapshot/rollback and Journal transaction status, but do not establish a durable independent before/after image and deletion tombstone for every relation edge. Therefore a transaction's generic `committed` flag or a command summary is not, by itself, a per-edge proof receipt.

## Minimum future evidence bundle

A future per-edge proof design should bind, at minimum:

- world and reset epoch;
- `relationId`, relation version, and endpoint CharacterIds;
- relation type and direction semantics;
- validity interval and lifecycle status;
- before/after immutable state hashes or snapshot references;
- command ID, transaction ID, idempotency key and event ID;
- causation/source event and provenance references;
- explicit delete/ended tombstone for removal and purge;
- transaction status (committed or rolled back);
- an authoritative state Readback and a separately checked projection Readback.

## State interpretation

| Evidence state | Required handling |
|---|---|
| Complete committed evidence + authoritative target readback + matching projection | Candidate for verified commit; production still requires real execution verification. |
| Complete rollback evidence + authoritative source readback + matching projection | Candidate for verified rollback. |
| Pending/missing transaction outcome or missing readback | `OUTCOME_UNKNOWN`; do not retry blindly or claim commit. Investigate the original idempotency context. |
| Ambiguous endpoint identity or state/projection mismatch | `CONFLICT`; stop automatic processing. |
| Name-only endpoint, command-summary-only evidence, absent tombstone or incomplete snapshot | `NOT_ESTABLISHED`; no commit claim. |

The V20.61.6 helper implements only synthetic acceptance conditions and deliberately hardcodes `commitClaimAllowed=false` and `retryAllowed=false`. It is not a live Readback adapter or a migration permit.
