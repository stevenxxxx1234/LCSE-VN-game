# PRE-09/V515-01 — Atomic Course Completion Receipt Issuance and Enrollment Closure

## Status
**Accepted — full CI verified.** Run #1081 / `52031886524`: V515-01 dedicated step passed; full workflow 146/146 steps passed, including full TypeScript check, production build and existing technique/NPC/mode/persistence regressions.

## Unit boundary
V514-03 deliberately separates Offering completion from per-student completion evidence. V515-01 closes exactly that boundary: one trusted instructor issues one immutable V511 Character receipt while the corresponding V512 Offering enrollment is marked completed with the same receipt ID.

This is not a second course catalog, Offering state machine, completion ledger, career-grade ledger, or qualification system. It reuses:
- V511 `ProfessionCourseCompletionReceiptV1` and Character ledger validation/append rules;
- V512 `ProfessionCourseOfferingStateV1`, completion receipt derivation, and enrollment completion transition;
- V513 exact Profession-version career progression;
- V514-02 read-only cross-domain reference closure;
- the existing `executeAuthoritativeMutation` / TurnTransaction boundary.

## Mutation contract
- Command: `character.profession-course.completion.record`
- Origin: `profession-course:completion-ledger:store`
- One mutation writes both the Character receipt ledger and the WorldStore Offering enrollment completion pointer.
- The issuer must be alive and be an assigned instructor for that exact completed Offering.
- The student must have an existing enrolled record; receipt data is derived from the pinned Course/Profession definitions, recorded attendance, passed assessment (when required), instructor list, facility list and enrollment evidence snapshot.
- Caller-supplied grade, attendance, score, reviewer or evidence is not accepted.
- Missing/corrupt ledger or reference evidence fails closed; no receipt is fabricated.
- CharacterStore's existing guarded write boundary is preserved; receipt writes use only the exact authorized command/origin pair.
- World Offering revision CAS, Character ledger preimage comparison, cross-store readback and the V514-02 reference closure run before transaction commit.
- Deterministic request/receipt IDs support idempotent retry. Existing receipt lookup does not bypass instructor authorization.
- A failed second-store write must roll back the first-store Character mutation through TurnTransaction.

## Files
- `services/professionCourseCompletionService.ts`
- `tests/v515-profession-course-completion-issuance.test.mjs`
- `package.json` isolated service bundle test command
- `.github/workflows/verify-pre-01-02-technique.yml`
- `package.json`
- `.github/workflows/verify-pre-01-02-technique.yml`

## Explicitly not claimed
This unit does not materialize required Book/Tool ownership or Facility access, authorize institutions/teacher qualifications, automate course scheduling/attendance, or complete NPC study/learning progression. Missing resource evidence remains UNKNOWN. Those are separate PRE-09 closures and must reuse the same V511/V512/V513 evidence authorities.
