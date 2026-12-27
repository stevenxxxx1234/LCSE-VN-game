# PRE-09/V523-01 — Unified Profession Qualification Evidence Resolver

Status: CLOSED / CI_VERIFIED
Verified workflow: Run #1270 (52165226688)
Exact tested code HEAD: 26c4997159ab19228764369afb05773fecaa477cbb8b3de97422a93805736c1d
Workflow result: 162/162 steps successful; 0 failures; 0 skipped.

## Scope and non-duplication

V523-01 adds one read-only evidence assembly boundary for qualification eligibility. It does not create another catalog, evidence ledger, assessment workflow, credential ledger, or mutation path.

It composes the existing authoritative sources:
- Profession Definition and Qualification Definition libraries, pinned to active versions.
- Character skill records resolved against the exact Profession skill-tree node; Character skill identity and Profession node identity remain separate.
- V511 Course completion receipts and exact Course/Profession definition versions.
- V511 practical attendance intervals from the corresponding completed Offering/Enrollment. Practice hours count only when both the Course kind and actual delivery mode are practical.
- V522 Book-study receipts for already-bound physical Profession Book items, reusing RES-06 binding history and exact Book/Profession versions.
- V521 assessment ledger, selecting an assessment matching the exact Character, Qualification/Profession versions and current issuer identity/version/status.
- V520 trusted issuer registry snapshot.
- V493 Character-owned prerequisite credentials.

The resolver explicitly does not count work-shift attendance or private-service delivery as practice-hour evidence. No planned course duration, arbitrary BookId, free-form claim, AI-generated assertion, or caller-provided evidence snapshot is accepted.

## Evidence-state semantics

- UNKNOWN: a required source is not materialized or cannot be established from available authoritative records. Examples include missing Character life-state, career progression, assessment ledger, Course receipts, or required Book-study source.
- BLOCKED: source data is present and internally valid, but the materialized evidence does not satisfy the Qualification requirements (for example, an insufficient skill tier or a deceased Character).
- CONFLICT: source records are malformed, tampered, ambiguous, or disagree with exact-version/reference bindings.

This preserves the distinction between “not known” and “known not to qualify”; absence is not silently converted into a negative fact or a passing result.

## Files

- domain/professionQualificationEvidenceResolver.ts
- tests/v523-profession-qualification-evidence-resolver.test.mjs
- Existing source contracts reused: professionQualificationRules.ts, professionCareerProgressionRules.ts, professionCourseCompletionLedger.ts, professionCourseCatalog.ts, professionCareerCourseReferenceClosure.ts, professionBookStudyReceiptLedger.ts, professionBookItemBindingRules.ts, professionQualificationIssuerRegistry.ts, professionQualificationAssessmentLedger.ts, and professionQualificationCharacterLedger.ts.

## Verification

The V523-01 contract test covers:
- Exact Profession node ↔ Character skill identity binding.
- Course completion and practical-hour derivation from instructor-verified attendance intervals.
- Book-study evidence from a bound physical Book receipt, not from a BookId alone.
- Passed assessment and current issuer snapshot.
- Missing life-state, career progression, assessment ledger, Course receipts, and Book-study evidence.
- Deceased Character and insufficient skill tier.
- Tampered Course receipt provenance.
- Read-only boundary and the absence of a caller-supplied evidence field in the resolver input contract.

Run #1270 completed 162/162 workflow steps with 0 failures and 0 skipped. The run included full TypeScript checking, production build, V523-01, all V522 units, RES-06-R2 through R5, and existing technique, NPC, dual-mode, and persistence regression gates.

## Explicit non-claims and next boundary

V523-01 only resolves eligibility evidence. It does not issue or revoke a Character credential, change Character/WorldStore state, or complete PRE-09. Credential issuance must be a separate authoritative transaction that consumes this resolver result, rechecks current revisions and actor authority at commit time, and writes through the existing V493 protected Character credential ledger. Do not duplicate V511/V522 evidence ledgers, V520 issuer history, V521 assessment events, RES-06 item binding, or the V493 credential data model.

Browser/IndexedDB manual end-to-end testing is not claimed.
