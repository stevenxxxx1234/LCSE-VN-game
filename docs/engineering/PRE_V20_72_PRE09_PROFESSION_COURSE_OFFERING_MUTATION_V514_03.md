# PRE-09/V514-03 — Authoritative Course Offering Mutation Service

## Status
**Accepted — full CI verified.** Run #1081 / `52031886524`: 146/146 steps passed, including full TypeScript check, production build, V514-01/02/03, V515-01 and all existing technique/NPC/mode/persistence regression gates.

## Scope delivered
- Adds one authoritative `world.profession-course.offering.mutate` command for Offering creation, candidate enrollment/withdrawal, session start/completion, attendance, assessment and Offering completion.
- All operations execute through `executeAuthoritativeMutation` and the existing TurnTransaction boundary; state revision CAS and readback are enforced.
- Creation requires exact active Course and Profession definition versions, a live creator, live assigned instructors, and active exact-profession facilities when facilities are assigned.
- Enrollment does not accept caller-provided evidence. It derives current career grade from the candidate's exact V513 progression, prerequisite completion receipts from the V511 Character ledger, and qualification credentials from the V493 Character ledger.
- Required book/tool ownership and facility access are deliberately not inferred from course participation, character location, or arbitrary IDs. If required evidence is not materialized, enrollment returns UNKNOWN and emits no mutation command.
- Attendance recorder must be an assigned live instructor; assessment actor must be one of the live reviewers. Assessment outcome is derived from the course minimum score, not caller supplied.
- Completing an Offering does not mark enrollments completed and does not mint Character receipts; those are reserved for the trusted issuer/receipt unit.

## Files
- `domain/gameCommand.ts`
- `domain/professionCareerCourseReferenceClosure.ts`
- `services/professionCourseOfferingService.ts`
- `tests/v514-profession-course-offering-service.test.mjs`
- `package.json` isolated service bundle test command
- `.github/workflows/verify-pre-01-02-technique.yml`

## Remaining PRE-09 boundaries
- Profession Definition activation is now implemented by PRE-09/V516-01 and Course Definition activation by PRE-09/V517-01; both preserve exact historical pins. Qualification and Facility activation/world-instance gates remain separate open boundaries. This service still offers only already-active exact Course/Profession versions.
- Teacher qualification, institution authorization, book/tool possession, and facility-access evidence still require authoritative materialization.
- Atomic V511 receipt issuance plus V512 Enrollment completion is now implemented by PRE-09/V515-01 and passed its dedicated step in Run #1081.
