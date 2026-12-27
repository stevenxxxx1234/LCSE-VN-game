# PRE-09/V518-01 — Profession Qualification Definition Activation Evidence Gate

## Status
**Accepted — full CI verified.** Run #1110 / `52041116638`, commit `43733b732301736800bf5d77116f838a0dc6b23ae595904c4557213450aa2ff8`: 149/149 workflow steps passed, including V518-01, full TypeScript check, production build and existing dual-mode/transaction/persistence/NPC regressions.

## Why this unit exists
V475/V476 intentionally create immutable Qualification Definitions as `draft` or `proposed` metadata. The ordinary update path rejects a direct transition to `active` with `ACTIVATION_REQUIRES_EVIDENCE_GATE`, while V475 eligibility/credential issuance requires an active Qualification Definition. No dedicated activation command existed. This unit closes that missing lifecycle transition without issuing a Character credential.

## Activation contract
- Only the current live protagonist may approve activation.
- The source Qualification Definition must be the current version and have lifecycle `draft` or `proposed`; active and retired definitions cannot be reactivated.
- The associated Profession identity must exist and its current definition must be `active`. The qualification schema currently binds Profession by ID rather than by exact Profession version; this unit preserves that existing model and does not silently introduce a schema migration.
- Activation appends a new immutable Qualification Definition version, changing only `definitionVersion` and `lifecycle`; skill requirements, prerequisites, course/book references, practice thresholds, assessment policy, issuer policy, validity/renewal policy and provenance remain unchanged.
- The append-only record stores `activationEvidence`: approver Character ID, approval world hour and exact source Qualification version.
- Library validation verifies evidence shape, source/target lifecycle, source version and immutable substantive content. Ordinary update remains unable to bypass activation.
- WorldStore executes `world.profession-qualification-library.activate` through the existing qualification mutation transaction helper. The helper checks Qualification/Profession revisions, validates cross-catalog Job Profile references, and verifies authoritative readback; the activation closure rechecks protagonist identity and liveness at preview and commit.
- The Qualification editor exposes an explicit “主角审批激活” action; saving a draft never activates it implicitly.

## Preserved boundaries
- Activating a Qualification Definition does not issue, renew or revoke any Character Credential.
- It does not fabricate course completion receipts, practice hours, book-study evidence, skill proofs, exam scores, reviewer identities or issuer accreditation.
- Credential issuance continues to require the existing V475 evidence evaluation, V493 Character-owned credential ledger, issuer authorization and authoritative transaction.
- Course and Profession activation remain separate V517-01 and V516-01 authorities.
- Teacher/institution authorization, Facility instance/access materialization, Book/Tool possession evidence and NPC learning automation remain separate PRE-09 work.

## Files
- `domain/professionQualificationLibrary.ts`
- `stores/useWorldStore.ts`
- `domain/gameCommand.ts`
- `components/ProfessionQualificationLibraryPanel.tsx`
- `tests/v518-profession-qualification-activation.test.mjs`
- `package.json`
- `.github/workflows/verify-pre-01-02-technique.yml`

## Acceptance coverage
- Active Profession identity required; inactive Profession fails closed.
- Draft activation appends v2 and preserves v1; approval provenance is retained.
- Stale version, invalid approver/time, retired source, direct-update bypass, mutated activation content and malformed evidence are rejected.
- Source wiring checks protagonist approval/liveness, authoritative GameCommand registration, UI action and use of the existing cross-catalog mutation/readback helper.
- Full TypeScript, production build and existing dual-mode, transaction, persistence and NPC regression gates remain mandatory.

## Not claimed
This unit does not complete PRE-09 or the pre-V20.72.0 preparatory stage. It does not implement an institution/issuer registry, trusted teacher accreditation, actual learning evidence acquisition, Facility world instances, inventory-backed Book/Tool ownership or NPC autonomous education.
