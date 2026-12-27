# PRE-09/V516-01 — Profession Definition Activation Evidence Gate

## Status
**Accepted — full CI verified.** Run #1093 / `52034619390`, commit `122b494508c2740eb703102f9bed64a03cd75e5a8f67218b4b21504fa5992af8`: 147/147 workflow steps passed, including V516-01, full TypeScript check, production build and existing mode/transaction/persistence regressions.

## Why this unit exists
The Profession Definition editor intentionally creates `template` / `proposed` versions. Ordinary `updateProfessionDefinitionV1` rejects a direct transition to `active` with `ACTIVATION_REQUIRES_EVIDENCE_GATE`. No existing activation command or UI action existed. This unit adds the missing explicit approval path without weakening that guard.

## Activation contract
- Only the current protagonist may approve activation, and the protagonist must be alive.
- The current version must be `template` or `proposed`; retired and already-active versions cannot be reactivated through this path.
- Activation appends a new immutable version with lifecycle `active`; it never rewrites the source version or existing contracts.
- The activation version changes only `definitionVersion` and `lifecycle`. All substantive definition content must be byte-stable under the library validator.
- The append-only version record carries `activationEvidence`: approver Character ID, approval world hour and exact source definition version.
- System seed activation first records the immutable baseline version, then appends the active version.
- WorldStore executes `world.profession-library.activate`, checks protagonist identity/liveness, CAS-checks the Profession library and all dependent catalog revisions, validates Job Profile and Qualification compatibility, then verifies readback.
- The editor exposes an explicit confirmation button; it does not silently activate on save.

## Reference semantics
Existing Course, Qualification, Job Profile, Book, Tool and Facility definitions remain pinned to the exact Profession version they were authored against. This operation does not rewrite those references. New dependent definitions should bind the newly active version. Historical definitions and existing contracts are preserved; any migration/rebase is a separate unit.

## Files
- `domain/professionDefinitionLibrary.ts`
- `stores/useWorldStore.ts`
- `domain/gameCommand.ts`
- `components/ProfessionDefinitionLibraryPanel.tsx`
- `tests/v516-profession-definition-activation.test.mjs`
- `package.json`
- `.github/workflows/verify-pre-01-02-technique.yml`

## Acceptance coverage
- Seed baseline plus active v2; custom template plus active v2.
- Immutable content check, activation provenance, stale version, invalid approver/time, retired state and direct-update bypass rejection.
- Source-wiring assertions for protagonist approval, authoritative command, dependency revision checks and readback.
- Full TypeScript, production build and existing mode/transaction/persistence regressions remain mandatory.

## Scope not claimed
This does not activate Course definitions; their existing delivery gate remains separate. It does not migrate historical references, create Job Profiles, issue Qualification credentials, or materialize Book/Tool/Facility instances.
