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

**IMPLEMENTED / FULL_PRE_WORKFLOW_WIRED / LATEST_HEAD_CI_PENDING.** The V545 test is already registered in the `package.json` aggregate test sequence and the full PRE workflow's final existing regression matrix (`test:v545-npc-memory-source-evidence`); its test file and report are included in the workflow artifact. Run #1494 (`52823917592`) on pre-V544-second-fix HEAD `b3d6ecf...` failed at PRE-11 step 140: the production `turnTransaction.ts` correctly exports `getActiveTurnTransactionId`, but the PRE-11 integration harness's mocked `./turnTransaction` module did not expose the newly imported getter. This is a test-harness contract gap, not a production transaction failure. The stub now exports `getActiveTurnTransactionId()` from its active fixture transaction state in commit `7e6bffd...`. Run #1495 (`52830230053`) contains the V544 second fixture correction but predates this harness fix; Run #1496 (`52830597917`) is queued on latest HEAD `7e6bffd40278f5731c08ad38de8581dbd4d9b7dfd3d830df844d8693af5fad1b`, which contains both corrections. Require TypeScript/build, V545 regression, V335 fixture, PRE-11 360/3,600-day integration and all remaining gates/artifact steps to pass before marking this unit CI_ACCEPTED.

## Compatibility and invariants

- Legacy `NpcMemoryRecord` values without `sourceTransactionId` remain readable and are explicitly classified `LEGACY_UNLINKED`.
- New WorldTick-generated memories fail closed if no active TurnTransaction exists.
- Source transaction references are causal/audit links; they do not claim that every narrative sentence is proven by the transaction.
- Evidence retrieval is on-demand and bounded (maximum 500 archive entries); NPC profiles continue to store only structured memory plus the transaction reference.


## V545 test-runner correction (2026-12-31)

- The first active-branch full PRE run exposed a second, independent harness issue: the V545 test imports compiled CommonJS modules from `.test-build/domain/`, but its npm script invoked the test directly without preparing or compiling those modules. This caused a missing `npcMemoryEvidenceRules.js` failure despite the production source being present.
- Commit `208e104` makes the existing V545 test script self-contained: it prepares the isolated test build, compiles `domain/npcAgentRules.ts` and `domain/npcMemoryEvidenceRules.ts` (including their TypeScript dependency closure) with `--noEmitOnError`, then runs the existing regression test. No production code, memory semantics, archive behavior, or world rules changed.
- The change is committed to the active branch and triggered new full-PRE and browser/IndexedDB workflows at commit `208e104dde4c1465beff2e26ace5ea9e72d6aee8a8e7f43171c99e8175d3faa9` (runs `52848076168` and `52848076298`). The earlier run on `c47a518...` does not include this fix and must not be used as acceptance evidence for it.
- **Status: TEST_RUNNER_FIXED / TARGETED_AND_FULL_CI_PENDING.** Do not mark PRE-12/V545 CI_ACCEPTED until the new run passes the focused V545 gate and all later workflow gates.
