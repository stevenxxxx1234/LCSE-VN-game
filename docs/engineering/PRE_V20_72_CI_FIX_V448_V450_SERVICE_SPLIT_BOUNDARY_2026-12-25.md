# PRE-V20.72.0 CI repair — restore strict V448/V450 module boundary

Date: 2026-12-25
Branch: `feature/pre-01-02-technique-progression`
Parent HEAD: `7c4ae8744726c84a1bf511fd253e60c184bea45bef20d0ad713ed6a9bbaa58ae`
CI run #765 `51711460546` failed at the V448 no-write source guard.

## Root cause

The first service split used the wrong source boundary and moved the V448 preview implementation into the new V450 service while leaving only its imports in the preview service. This did not satisfy the intended read-only module contract.

## Repair

- Restores `PlayerJobInterviewerCharacterDraftV1`, the unique-name snapshot helper and `preparePlayerJobInterviewerCharacterDrafts` to `services/playerJobInterviewCandidateService.ts`.
- Keeps that V448 module free of `executeAuthoritativeMutation`, world-store writes and the V450 application persistence entry point.
- Keeps only `preparePlayerJobInterviewForAdmission` and its source-fingerprint/transaction/readback helpers in `services/factionAdmissionInterviewService.ts`, which imports the read-only preview builder.
- Strengthens V450 tests to assert the read-only/persistence split.

No Character lifecycle, content policy, A/B/C admission, world state, relationship, transaction semantics or gameplay rules are altered.

## Verification

The new HEAD triggers full TypeScript/build and the blocking PRE-01/02 workflow. V448's read-only guard and V450's authoritative persistence guard must both pass.

## Status

`V448_V450_SERVICE_BOUNDARY_RESTORED / CI_PENDING`; no PRE-10 or pre-stage acceptance is implied.