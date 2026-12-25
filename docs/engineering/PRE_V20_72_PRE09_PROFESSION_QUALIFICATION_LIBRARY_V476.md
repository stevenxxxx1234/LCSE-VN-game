# PRE-09/V476 — Append-Only Profession Qualification Definition Library

## Unit identity

- Unit: `PRE-09/V476`
- Parent commit: `a159a72dd34626e5a3d9f4a975b261fa143459f73d2dc098c833b39cde7c6830`
- Branch: `feature/pre-01-02-technique-progression`
- Scope: create a separate, versioned library for qualification **definitions**, reusing the V475 qualification domain contract.

## Delivered

1. Adds an empty-by-default `ProfessionQualificationLibraryStateV1`; it fabricates no qualification or credential records. Each record is an immutable snapshot with `qualificationId@definitionVersion`, a change kind, world-hour timestamp and full qualification definition.
2. Current qualification definitions are derived from the highest saved version per ID. State validation enforces schema/revision, unique record IDs, contiguous version histories, allowed lifecycle changes, world-hour validity, linked active/draft profession definitions, every V475 qualification validator and the whole prerequisite graph.
3. Adds single and bounded atomic bulk creation (1–100), optimistic version updates, duplication and retirement. All mutations revalidate the complete resulting catalog and append records instead of editing prior snapshots.
4. Creation accepts only `draft` or AI-origin `proposed` definitions; direct activation is blocked. Updates cannot change identity or skip a version, stale expected versions conflict, and AI updates are explicitly unsupported until a constrained AI proposal contract exists.
5. A qualification must already be referenced by its owning profession definition's `qualificationIds`. Required course/book references and prerequisite qualifications must also be linked by the profession definition; the library never silently patches an unrelated profession.
6. Duplication produces a new player-authored draft ID while retaining the same owning profession and explicit prerequisite/course/book/skill policy. It is rejected unless the owning profession definition is also updated to list the new qualification ID.
7. Includes profession/kind/lifecycle filters and incoming prerequisite reference discovery. Retirement appends a retired version; history and references remain available.

## Preserved boundaries

- This is a separate library from V468's Profession Definition library and V475's character credential rules.
- It does not issue a credential, enroll a character in a course, grant skills, infer a course completion, create a School/Curriculum/EducationProgram, appoint an examiner or activate a qualification.
- It does not alter existing faction academy offers, course study, book ownership/study, profession contracts, C-layer hiring, salary, membership, shared relationships or either interaction mode.
- All existing global world-content restrictions and the V475 life/cultivation track, 5/12 profession-grade, skill-rank, assessment, issuer and female-only policy checks remain in force.

## Verification

- Adds `test:v476-profession-qualification-library` and a matching feature-workflow step.
- Tests cover empty-state resolution, linked definition creation, invalid profession/reference rejection, AI proposed-only creation boundary, version history and optimistic conflicts, no direct activation, duplicate/bulk operations, prerequisite cross-references (including two inbound dependants), filtering, retirement and corrupt-history rejection. Duplicate-batch tests use a profession definition that explicitly links the candidate qualification ID, so they reach and test the batch duplicate-ID guard rather than the earlier referential-integrity guard.
- This is a domain library foundation only; WorldStore/SaveBundle persistence, credential storage on the existing Character authority, and real issuer/assessment transactions remain subsequent units.
