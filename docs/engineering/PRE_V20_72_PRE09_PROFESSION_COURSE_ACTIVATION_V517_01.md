# PRE-09/V517-01 — Profession Course Definition Activation Evidence Gate

## Status
**Accepted — full CI verified.** Run #1102 / `52040095077`, commit `a495e7510262ba92040fc116b936b46b07fa1cd92441ec7dc44c6f3fd22e4c29`: 147/147 workflow steps passed, including V517-01, full TypeScript check, production build and existing mode/transaction/persistence regressions. The initial run exposed a missing runtime allowlist entry; that omission was fixed and the complete workflow rerun passed.

## Why this unit exists
V479 deliberately created immutable Course Definitions as `draft` / `proposed` metadata, separate from actual Offerings, Sessions, attendance and completion receipts. The existing Course update path rejects direct lifecycle promotion with `ACTIVATION_REQUIRES_DELIVERY_GATE`. Yet V512/V514 Offering creation requires an exact active Course Definition and an exact active Profession Definition. Without an explicit activation command, a valid course could never enter the delivery pipeline through supported production paths.

This unit closes only that lifecycle gap. It does not create an Offering or alter course delivery.

## Activation contract
- Only the current protagonist may approve activation, and the protagonist must be alive.
- The source Course version must be the current version and have lifecycle `draft` or `proposed`; already-active and retired definitions cannot be reactivated.
- The exact Profession Definition ID/version pinned by the Course must exist and already be `active`. A newer Profession version is not silently substituted.
- Activation appends a new immutable Course version, changing only `definitionVersion` and `lifecycle`; all curriculum, assessment, prerequisites, resource references and provenance remain unchanged.
- The append-only record stores `activationEvidence`: approver Character ID, approval world hour and exact source Course version.
- Library validation verifies evidence shape, source/target lifecycle, monotonic version identity and byte-stable substantive Course content. Ordinary update remains unable to bypass activation.
- WorldStore executes `world.profession-course-library.activate`, rechecks protagonist identity/liveness, CAS-checks the Course and Profession revisions plus Qualification, Facility, Book, Tool and Job Profile dependency revisions, validates cross-catalog references, and verifies authoritative readback.
- The Course editor exposes an explicit “主角审批激活” action; saving a draft remains a normal immutable edit and never activates it implicitly.

## Delivery semantics and preserved boundaries
- An active Course Definition is an approved curriculum template, not an actual class. The V514 Offering service still separately requires exact active Course/Profession versions, a live creator and live assigned instructors; it creates the actual Offering/Session schedule.
- This activation does not enroll Characters, schedule NPC study, record attendance, issue completion receipts, grant abilities, or issue Qualification credentials.
- Existing Offerings, completion receipts and historical references remain pinned to their exact historical Course/Profession versions. No automatic rebase or migration is performed.
- Missing Book/Tool possession or Facility access evidence remains UNKNOWN in the existing enrollment gate; activation does not fabricate resource evidence.
- Faction Learning Offer and its existing tuition/time/ability-learning transaction are untouched.

## Files
- `domain/professionCourseCatalog.ts`
- `stores/useWorldStore.ts`
- `domain/gameCommand.ts`
- `components/ProfessionCourseLibraryPanel.tsx`
- `tests/v517-profession-course-activation.test.mjs`
- `package.json`
- `.github/workflows/verify-pre-01-02-technique.yml`

## Acceptance coverage
- Active exact Profession snapshot required; inactive pinned Profession returns a hard failure.
- Draft activation appends v2 and preserves v1; exact approval provenance is retained.
- Stale versions, invalid approver/time, retired source, direct-update bypass, mutated activation content and malformed evidence are rejected.
- Source wiring verifies the protagonist approval boundary, registered authoritative command, dependency revision checks, guarded readback and explicit UI action.
- Full TypeScript, production build and existing mode/transaction/persistence regression gates remain mandatory.

## Not claimed
This unit does not complete PRE-09. Trusted instructor qualifications/institution authorization, Book/Tool possession and Facility access materialization, NPC course scheduling and attendance, long-cruise integration, browser restore/Undo and the full resource evidence chain remain separate closures.
