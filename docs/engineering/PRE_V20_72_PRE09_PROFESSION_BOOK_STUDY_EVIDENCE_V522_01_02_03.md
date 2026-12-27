# PRE-09/V522 — Profession Book Study Evidence Closure

## Unit identity
- Parent stage: V20.72.0 pre-stage / PRE-09 Profession, Education and Resource foundations
- Units: PRE-09/V522-01 (evidence ledger), PRE-09/V522-02 (persistence and rollback), PRE-09/V522-03 (player/NPC execution integration)
- Branch: `feature/pre-01-02-technique-progression`
- Verified code checkpoint: `cd409b0e8de64fe1fb7d6cf380fb8b43db26865743395e703ecd92c3e07d5169`
- Verification: GitHub Actions Run #1238 / `52150344171`; full workflow **161/161 successful steps, 0 failures, 0 skipped**.

## Delivered

### V522-01 — Append-only study evidence ledger
1. Added `domain/professionBookStudyReceiptLedger.ts`, an append-only ledger for completed study of an already-bound physical Profession Book item. Each receipt pins the CharacterId, physical item ID and fingerprint, exact Book and Profession definition versions, RES-06 binding version, Character learning-source ID, ability ID, source event, and world-hour interval.
2. Receipt creation verifies that the exact physical item binding was valid at both study start and completion, and that the binding version and item fingerprint did not change during the interval. Historical records are validated against the append-only binding chronology; catalog/identity ambiguity is rejected rather than guessed.
3. Deterministic request/event identities make exact retries idempotent and conflicting retries fail. Duplicate receipt/request/event identities, invalid time intervals, invalid IDs, content-policy violations, malformed history and stale revisions are rejected.
4. `resolveProfessionBookStudyEvidenceV1` produces qualification book evidence only from valid receipts pinned to the requested Profession and Book definition. Missing required receipts remain **UNKNOWN**; a caller-supplied BookId or free-form learning claim is not evidence.
5. This unit reuses the existing Profession Book catalog and RES-06 physical item binding. It does not create another catalog, consume the physical book, or alter the existing learning rules for unbound/ordinary books.

### V522-02 — World persistence, snapshots and rollback
1. Added the receipt ledger to the authoritative WorldStore state and to the existing SaveBundle and TurnSnapshot contracts.
2. TurnTransaction captures and restores the receipt history with the rest of the world/character transaction. A failed parent command restores the exact prior ledger; no independent receipt write can survive a failed skill-learning transaction.
3. SaveBundle and TurnSnapshot validation check the receipt ledger against the required Profession Book binding state and exact Book/Profession catalog dependencies.
4. Legacy bundles/snapshots that omit this optional ledger remain compatible. Explicit null, malformed, partial or dependency-incomplete state fails closed; missing legacy state is not fabricated into evidence.

### V522-03 — Player and NPC study execution integration
1. The existing player `studyAbilityBook` path now appends a receipt inside the same authoritative ability-learning mutation after the Character skill and learning-source readback succeeds. Its existing timed-study behavior and `advanceWorldTime` pipeline remain intact.
2. The existing NPC `executeNpcBookStudyDuringWorldTick` path appends the same receipt within its parent world-advance transaction. It does not recursively advance time, consume the physical book, or create a second transaction.
3. Both paths perform a post-command readback of the learned ability, exact Book learning-source provenance and any required bound-book receipt. This closes the command-cache replay gap: a replayed command cannot report successful study while its required receipt is absent.
4. Existing Story/Erotic dual-mode routing, Character identity/relationship authority, skill progression, book ownership and world-time semantics were not redesigned or split.

## Code and tests
- Domain: `domain/professionBookStudyReceiptLedger.ts`; reuses `domain/professionBookItemBindingRules.ts`.
- Runtime/persistence: `stores/useWorldStore.ts`; `services/turnSnapshotContract.ts`; `services/turnTransaction.ts`; `domain/saveBundleContract.ts`; `services/abilityService.ts`.
- Tests: `tests/v522-profession-book-study-receipt-ledger.test.mjs`; `tests/v522-profession-book-study-receipt-persistence.test.mjs`; `tests/v522-profession-book-study-runtime-integration.test.mjs`; existing `tests/v342-npc-book-study-worldtick.test.mjs`; `tests/v372-turn-archive-transaction.integration.test.mjs`.
- Package/CI wiring: `package.json` and the repository verification workflow include all three V522 test units.

## Acceptance and preserved boundaries
- Run #1238 / `52150344171`, exact code checkpoint above: **161/161 successful workflow steps; 0 failures; 0 skipped**. The full TypeScript check, production build, all V522 ledger/persistence/player-NPC integration tests, existing PRE-09/RES-06 tests, and the existing technique, NPC, dual-mode, faction, and persistence regression gates passed.
- No parallel Book catalog, qualification ledger, or transaction path was introduced. Book learning remains distinct from qualification evidence: a Character may retain existing learning behavior, but only a valid receipt for a bound physical Profession Book can satisfy the corresponding qualification Book requirement.
- This closes the Profession Book study evidence source only. It does **not** issue or revoke qualifications, materialize missing practice-hour evidence, or complete PRE-09 as a whole. Credential issuance must derive its evidence from the authoritative V520 issuer registry, V521 assessment ledger, V511 course receipts, V522 Book receipts, Character skill state and any future verified practice source. Missing/ambiguous evidence remains UNKNOWN.
- Browser/IndexedDB manual end-to-end acceptance is not claimed.

## Status
**CLOSED / CI_VERIFIED.** V522-01, V522-02 and V522-03 are independently identified and jointly accepted at the verified checkpoint above. The next PRE-09 work must first inventory existing verified practice/service-hour sources and the existing V493 Character credential ledger/authorization boundary; it must not duplicate V511 course receipts, V520 issuer history, V521 assessments, RES-06 bindings or this V522 study ledger.
