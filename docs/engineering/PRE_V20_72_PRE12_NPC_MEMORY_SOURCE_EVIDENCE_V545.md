# PRE-12/V545 — NPC bounded-memory transaction provenance and evidence retrieval

## Scope and gap

The PRE-12 planning requirement is not satisfied by a bounded memory list alone: each memory must retain a resolvable source reference, while NPC runtime must not load full archive history. Existing `NpcMemoryRecord` had a 200-record cap but no evidence reference. The append-only StoryArchive already indexes committed `TRANSACTION` and `DOMAIN_EVENT` sources; this unit reuses that index instead of adding another archive or memory store.

## Implementation

- Added optional `NpcMemoryRecord.sourceTransactionId`. Absence remains valid only for legacy records; malformed references are rejected and normalization preserves valid references.
- Exposed `getActiveTurnTransactionId()` from the existing transaction owner. Production WorldTick now requires an active transaction and attaches the same transaction ID to economy, life-support and death memories.
- Added pure `resolveNpcMemoryEvidenceV1` resolution statuses: `LEGACY_UNLINKED`, `ARCHIVE_LINKED`, `TRANSACTION_ONLY`, `SOURCE_PENDING`, `SOURCE_ROLLED_BACK`, `SOURCE_NOT_FOUND`, and `SOURCE_INTEGRITY_CONFLICT`.
- Added read-only `resolveNpcMemoryEvidence(characterId, memoryId)` service. It queries the existing StoryArchive transaction index, DomainEvent journal and TurnHistory snapshot; it returns bounded metadata references, not full scene text.
- A transaction with no narrative scene remains a transaction-level evidence pointer; a legacy memory is reported as unlinked rather than receiving fabricated provenance.
- No AI hypothesis is promoted into NPC memory or authoritative world facts. No dual-mode, content policy, gameplay rule, economic settlement or world mutation semantics were changed.

## Files

- `domain/v214ModelExtensions.ts`
- `domain/npcAgentRules.ts`
- `domain/npcMemoryEvidenceRules.ts`
- `services/turnTransaction.ts`
- `services/actionHandler.ts`
- `services/npcMemoryEvidenceService.ts`
- `tests/v545-npc-memory-source-evidence.test.mjs`

## Commits

- `edf6d9a` — active transaction ID readback
- `9da40de` — additive NPC memory provenance field
- `dae001a` — WorldTick transaction getter import
- `a146481` — source-reference validation and legacy preservation
- `9f6195f` — bind production memory writes to the active transaction
- `9f5d17a` — typed evidence-resolution rules
- `e97b12e` — archive/journal/TurnHistory resolver
- `1da1f88` — provenance, rollback-state and retrieval regression tests

## Acceptance status

**IMPLEMENTED / CI_PENDING.** The targeted test is added but not yet wired into the full PRE workflow. The full PRE workflow run #1485 is still validating the preceding V544 fixture correction. Add the V545 test to the package test registry and PRE workflow, then require TypeScript, production build, the V545 test and the full PRE workflow to pass before closing this unit.

## Compatibility and invariants

- Legacy `NpcMemoryRecord` values without `sourceTransactionId` remain readable and are explicitly classified `LEGACY_UNLINKED`.
- New WorldTick-generated memories fail closed if no active TurnTransaction exists.
- Source transaction references are causal/audit links; they do not claim that every narrative sentence is proven by the transaction.
- Evidence retrieval is on-demand and bounded (maximum 500 archive entries); NPC profiles continue to store only structured memory plus the transaction reference.
