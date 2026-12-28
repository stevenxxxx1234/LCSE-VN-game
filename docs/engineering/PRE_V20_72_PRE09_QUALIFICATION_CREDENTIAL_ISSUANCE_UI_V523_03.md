# PRE-09/V523-03 — Qualification Credential Issuance UI Integration

## Scope

Integrate the authoritative V523-02 credential issuance transaction into the existing Profession Qualification Assessment workflow. This unit adds no new credential ledger, issuer authority, assessment ledger, or evidence resolver. It reuses the existing V493 Character-owned credential ledger and V520/V521/V523 domain services.

## Implemented behavior

- The existing `ProfessionQualificationAssessmentPanel` now exposes issuance from the existing append-only assessment history rather than creating a parallel qualification screen.
- An issuance action is rendered only for a passed assessment that is the latest matching record for the same candidate CharacterId, qualification ID, and issuer ID. A superseded passed assessment cannot initiate issuance.
- An active credential for the same qualification suppresses duplicate issuance UI.
- The action passes only candidate/profession/qualification/issuer identity selectors and fresh request/credential IDs to `issueProfessionQualificationCredentialV1`. It does not pass caller-supplied evidence or treat assessment reference IDs as evidence.
- The service remains authoritative: it independently resolves current evidence, verifies the living protagonist as issuing actor, revalidates evidence and world time inside the authoritative mutation boundary, and verifies the committed Character ledger readback. UI gating is convenience only, not an authorization boundary.
- BLOCKED, UNKNOWN, CONFLICT, and thrown failures are surfaced as failure feedback; success feedback is shown only for an authoritative ISSUED result.
- Existing assessment reviewer policy, score threshold, assessment append-only history, dual-mode interaction behavior, Character identity, and world-time behavior are not changed.

## Verification

- Added `tests/v523-profession-qualification-credential-issuance-ui.test.mjs` and wired it into the existing test/CI path.
- The contract test verifies the existing panel uses the authoritative service; issuance is limited to passed, latest matching assessments; active credentials suppress duplicates; caller references are not presented as qualification evidence; and the panel does not write Character state directly.
- The test also anchors the existing V521 assessment UI pass/fail authority.
- GitHub Actions Run #1278 / 52317675032, exact tested HEAD `2d605bf85fd3adbcd2618e26db60114892e54a129eae36af515b03c518f25052`: **164/164 steps successful, 0 failures, 0 skipped**. Full TypeScript check, production build, and all configured PRE-01—PRE-12, V523/V522/RES-06, dual-mode, NPC, transaction, archive, and persistence regression steps in this workflow passed.

## Explicit limits

- This is source/contract and CI verification; browser-driven UI interaction, IndexedDB persistence in a real browser session, and manual usability testing are not claimed.
- Credential revocation, renewal/reinstatement policy and orchestration are not implemented by this unit.
- This unit closes only V523-03, not PRE-09 as a whole and not the V20.72.0-preparatory stage.

## Closure

**Status: CLOSED / CI_VERIFIED.** The next PRE-09 work must first audit whether credential lifecycle (expiry/revocation/renewal), employment admission consumption, and end-to-end course/book/practice evidence are already covered by existing units. Do not create parallel ledgers or repeat V493/V520/V521/V522/V523 responsibilities.
