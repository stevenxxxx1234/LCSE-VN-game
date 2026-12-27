# PRE-09/V521-01 — Authoritative Qualification Assessment Ledger

## Unit identity
- Parent stage: V20.72.0 pre-stage / PRE-09 Profession, Education and Resource foundations
- Unit: PRE-09/V521-01
- Branch: `feature/pre-01-02-technique-progression`
- Verified code checkpoint: `85919a5a4edbd5a918033bfe4bb86b8dd0a0aaacbc4d61d0006ab2d80e349f89`
- Verification: GitHub Actions Run #1229 / `52126480604`; complete workflow 158/158 successful steps, 0 failures, 0 skipped.

## Problem closed
V475 defined immutable qualification assessment policy and an assessment evidence shape, but did not provide an append-only authoritative assessment record. Without a ledger, callers could present caller-shaped pass/fail snapshots, unverified reviewer identities, or an issuer snapshot disconnected from the V520 trusted issuer registry.

## Delivered
1. Added `domain/professionQualificationAssessmentLedger.ts`, an append-only assessment ledger with global revision, per-record identity, request idempotency and strictly ordered world-time evidence.
2. Each assessment pins the exact Profession Definition version, Qualification Definition version, issuer FactionId, issuer-registry global revision and issuer-specific version. The trusted issuer snapshot is derived through V520's resolver; the caller cannot assert accreditation or issuer status.
3. The result is derived from the pinned Qualification Definition's assessment policy: allowed assessment kind and minimum score. The caller supplies a score and kind, not a trusted outcome.
4. Reviewer identities are stable CharacterIds resolved through the existing Faction identity, organization and position model. Candidates cannot review themselves; reviewers must be unique, alive and affiliated with the exact issuer Faction. The configured minimum reviewer count is enforced.
5. Authorized reviewer roles reuse existing Faction semantics: controller, owner, manager, supervisor and executive. Managerial roles require the existing position policy to be enabled and a qualifying organization tier (tier 3 or above); disabled or under-tier assignments do not become assessment authority.
6. The acting CharacterId must be one of the reviewers. The mutation service separately binds that claimed actor to the actual current protagonist identity, preventing a direct store-service caller from impersonating another authorized reviewer.
7. Evidence reference IDs are bounded, validated as IDs and passed through the existing global world-content policy. A reference ID is an anchor only; it is not presented as proof that an external file or course artifact was independently verified.
8. The ledger validator rechecks pinned Profession/Qualification catalog versions, issuer history, outcome derivation, reviewer snapshot structure, idempotency and evidence-reference content policy. Corrupt or missing dependencies fail closed.

## Tests
- `tests/v521-profession-qualification-assessment-ledger.test.mjs`
- Coverage includes derived pass/fail, allowed assessment kinds, exact catalog versions, trusted issuer status, reviewer identity/authority, candidate self-review rejection, minimum reviewer count, under-tier managerial rejection, duplicate/idempotent requests, revision conflicts, malformed identifiers, bounded payloads, content-policy rejection and tampered persisted outcomes/authority snapshots.

## Preserved boundaries
- Reuses V475 Qualification Definitions, V520 issuer registry, stable CharacterId/FactionId and existing Faction organization/position rules. No parallel Qualification catalog, institution entity or reviewer authority system was introduced.
- Does not issue or revoke Character credentials.
- Does not fabricate Course, Book-study, practice-hour or prerequisite-credential evidence. Missing evidence remains UNKNOWN for the later credential service.
- No dual-mode, relationship authority, NPC action, profession eligibility or existing game-flow rule was weakened.

## Status
**CLOSED / CI_VERIFIED.** Run #1229 verified the exact code checkpoint above as part of 158/158 successful workflow steps. Browser/IndexedDB manual E2E is not claimed.
