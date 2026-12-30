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

**IMPLEMENTED / FULL_PRE_WORKFLOW_WIRED / RUNNER_FIXED / CI_PENDING.** The V545 regression is registered in the Full PRE final regression matrix and its test/report are included in the workflow artifact. The PRE-11 harness mock omission was fixed in commit `7e6bffd`; the subsequent V545 missing compiled-module failure was fixed in commit `208e104dde4c1465beff2e26ace5ea9e72d6aee8a8e7f43171c99e8175d3faa9`, whose npm script now prepares `.test-build`, compiles `npcAgentRules.ts` and `npcMemoryEvidenceRules.ts` with `--noEmitOnError`, then runs the test. Full PRE Run #1500 (`52848076168`, HEAD `208e104`) passed the PRE-11/V529-01 3,600-day cruise and 190/193 steps, then failed at the final V545 regression compile. The isolated compiler entrypoints omitted the ambient Character augmentations in `domain/v213ModelExtensions.ts` (notably `lifeStatus`), so imported NPC practice/insight/book-study rules failed type checking. This is a test-build input-set defect, not a production runtime failure. Commit `a3859f312fc78c57d0dccaf22f98a859971f1a7c24dfc377c24e97e2652d7724` updates the V545 runner to compile the same `types.ts` + V213/V214/V216/V217 augmentation set and NPC rule dependency set already used by V336/V338/V340, with `--noEmitOnError`. Full PRE Run #1519 (`52857146542`, HEAD `a3859f3`) failed earlier at the repository-wide TypeScript check on the separate V550 candidate-map type inference and never reached V545. V550's type inference was corrected in commit `eedef9a6f095046c749f9655e8084777bf8a7da408e7d6fe481b8c98c518d3e4`. Full PRE Run #1520 (`52857442253`, HEAD `eedef9a6`) is running with both corrections; Browser Run #85 (`52857442224`) is queued with a fast V545 preflight. Browser Run #85 (`52857442224`, HEAD `eedef9a6`) completed successfully and passed the exact V545 preflight step (step 5) using the expanded augmentation build; the same run also passed B01/V550/B02/V549. Full PRE Run #1520 (`52857442253`) has passed the repository-wide TypeScript check and is progressing through the regression matrix (step 22). The runner fix is preflight-verified but not Full-PRE-accepted until the final V545 regression and all later gates pass.

## Compatibility and invariants

- Legacy `NpcMemoryRecord` values without `sourceTransactionId` remain readable and are explicitly classified `LEGACY_UNLINKED`.
- New WorldTick-generated memories fail closed if no active TurnTransaction exists.
- Source transaction references are causal/audit links; they do not claim that every narrative sentence is proven by the transaction.
- Evidence retrieval is on-demand and bounded (maximum 500 archive entries); NPC profiles continue to store only structured memory plus the transaction reference.


## V545 test-runner correction (2026-12-31)

- The first active-branch full PRE run exposed a second, independent harness issue: the V545 test imports compiled CommonJS modules from `.test-build/domain/`, but its npm script invoked the test directly without preparing or compiling those modules. This caused a missing `npcMemoryEvidenceRules.js` failure despite the production source being present.
- Commit `208e104` makes the existing V545 test script self-contained: it prepares the isolated test build, compiles `domain/npcAgentRules.ts` and `domain/npcMemoryEvidenceRules.ts` (including their TypeScript dependency closure) with `--noEmitOnError`, then runs the existing regression test. No production code, memory semantics, archive behavior, or world rules changed.
- The change is committed to the active branch at `208e104dde4c1465beff2e26ace5ea9e72d6aee8a8e7f43171c99e8175d3faa9`. Full PRE Run #1500 (`52848076168`) is still running its 3,600-day cruise; Full PRE Run #1518 (`52855535018`) is queued and contains the V550/V551 acceptance steps. The old pre-fix run must not be used as acceptance evidence.
- **Status: TEST_RUNNER_FIXED / FULL_PRE_CI_PENDING.** Do not mark PRE-12/V545 CI_ACCEPTED until Run #1500 or the newer Run #1518 passes the V545 gate and every later workflow gate.
