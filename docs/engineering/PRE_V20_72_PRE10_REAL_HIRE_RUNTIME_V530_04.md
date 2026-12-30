# PRE-10/V530-04 — Real interview-accepted salary to employment contract integration

Date: 2026-12-30

## Scope

Strengthen the existing V433 A/B/C admission-dimension runtime test rather than create a parallel admission harness. The C-layer approval now invokes the production professionalService.hireCharacterToFaction implementation; the test no longer substitutes a fake hire writer.

## Integration path

- A real seven-round passed PlayerInterview progress record is assembled with a final-round finish-now decision.
- The applicant-accepted salary receipt is created by createPlayerInterviewSalaryAcceptanceV1 and fingerprinted against the live application selection, selected job options, authoritative opening and applicant identity.
- factionAdmissionService.approveFactionAdmissionDimension resolves that accepted receipt, then calls the real professionalService.hireCharacterToFaction.
- The real hire service revalidates the opening, skill, salary quote, employer one-month payroll capacity and position policy; it decrements the opening quota in its authoritative beforeExecute phase, then writes the active Profession contract through Character Store readback.

## Assertions

- The exact accepted quote and quoted annual salary reach the real hire service.
- The resulting Profession contract id is deterministically linked to the admission application and job opening; its employer, opening, active status and annual salary read back.
- The opening quota is decremented exactly once and closes at zero.
- Existing layer-B membership and student enrollment records are unchanged by the layer-C hire; employment does not duplicate either relationship.
- Hiring checks employer payroll capacity but does not prematurely deduct salary.
- The accepted salary receipt remains attached to the admission application for audit.

## Transaction boundary

The test uses a deterministic authoritative-mutation adapter with snapshot rollback for its store fixture. Production TurnTransaction failure/recovery semantics remain covered by PRE-11/V503 and this unit does not claim browser/IndexedDB or real database acceptance.

Status: IMPLEMENTED / CI_PENDING. This extends the existing V433 test and workflow step; no duplicate admission or salary-acceptance runner is introduced.