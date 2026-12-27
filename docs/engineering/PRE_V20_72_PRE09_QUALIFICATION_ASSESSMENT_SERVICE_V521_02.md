# PRE-09/V521-02 — Transactional Assessment Service and Persistence

## Unit identity
- Parent stage: V20.72.0 pre-stage / PRE-09 Profession, Education and Resource foundations
- Unit: PRE-09/V521-02
- Branch: `feature/pre-01-02-technique-progression`
- Verified code checkpoint: `85919a5a4edbd5a918033bfe4bb86b8dd0a0aaacbc4d61d0006ab2d80e349f89`
- Verification: GitHub Actions Run #1229 / `52126480604`; complete workflow 158/158 successful steps, 0 failures, 0 skipped.

## Delivered
1. Added `services/professionQualificationAssessmentService.ts` and a WorldStore action that route assessment creation through the existing GameCommand and TurnTransaction boundary.
2. Mutations require expected assessment-ledger, Profession Definition, Qualification Definition and issuer-registry revisions. Request IDs are idempotent; stale catalog/issuer context fails before writing.
3. The service binds `actorCharacterId` to the actual protagonist identity from CharacterStore, rechecks it inside the transaction, and then relies on V521-01's reviewer resolver. An authorized reviewer cannot be impersonated by supplying their ID to the store action.
4. The service checks write readback inside the transaction before the command can commit, then validates the committed readback against the preview. A missing write or mismatched state rolls back rather than leaving a partially committed assessment.
5. WorldStore initializes and persists the new assessment ledger. TurnSnapshot captures and restores it; TurnTransaction rollback restores the exact append-only history and does not create an Undo entry on failure.
6. SaveBundle and TurnSnapshot validation require the complete PRE-09 versioned catalog dependency bundle when assessment history exists: Profession Definition, Qualification, Course, Book, Tool, Facility and Job Profile libraries, plus the trusted issuer registry.
7. Legacy SaveBundles and TurnSnapshots that omit the new optional ledger remain compatible. A null, malformed or dependency-incomplete ledger fails closed; null SaveBundle state is rejected during bundle creation rather than emitting a corrupt bundle.
8. Country-graph replacement validates the assessment ledger against the new world graph, preserving the existing issuer-Faction reference closure.

## Tests
- `tests/v521-profession-qualification-assessment-service.test.mjs`
- `tests/v521-profession-qualification-assessment-persistence.test.mjs`
- `tests/v372-turn-archive-transaction.integration.test.mjs`
- Coverage includes protagonist actor authentication, stale revisions, command failure, in-transaction write readback mismatch, issuer-context races, SaveBundle validation, TurnSnapshot validation, complete catalog dependencies, legacy compatibility, null/corrupt fail-closed behavior and exact transaction rollback.

## Preserved boundaries
- Uses the existing command journal, WorldStore, SaveBundle, TurnSnapshot and TurnTransaction; no parallel transaction or persistence path was introduced.
- Existing Character deletion and relationship mechanisms were not changed.
- The assessment ledger remains separate from the V493 Character credential ledger; this unit does not issue credentials.

## Status
**CLOSED / CI_VERIFIED.** Run #1229 verified the exact code checkpoint above as part of 158/158 successful workflow steps. Browser/IndexedDB manual E2E is not claimed.
