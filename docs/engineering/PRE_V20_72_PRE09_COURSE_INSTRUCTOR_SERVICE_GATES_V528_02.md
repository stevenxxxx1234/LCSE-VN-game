# PRE-09/V528-02 — Authoritative Course Instructor Service Gates

## Status

**Closed / CI_VERIFIED as a service-enforcement unit.** PRE-09 overall remains open.

## Scope

V528-02 connects the V528-01 instructor authority resolver to the existing authoritative Course Offering and completion services. The gate is enforced at the mutation boundary, not merely by hiding or disabling UI controls.

The current authoritative service path revalidates instructor authority against current WorldState, Character credential state, pinned Course/Profession definition and current world time for:
- creating an Offering with assigned instructors;
- starting and completing scheduled sessions;
- recording attendance;
- assessment review, including the requirement that reviewers belong to the Offering's teaching-institution set;
- completing an Offering;
- issuing the immutable V511 Character Course Completion Receipt.

Receipt issuance re-resolves the instructor from the initial authoritative WorldStore/Character/Offering context and rechecks at the command's current world time. A stale UI snapshot or caller-selected instructor identity is not accepted as proof.

The existing Course Offering, Session, Career Grade, Character credential and Completion Receipt ledgers remain authoritative. No parallel school or teaching ledger was introduced.

## Code and tests

- `services/professionCourseOfferingService.ts`
- `services/professionCourseCompletionService.ts`
- `domain/professionCourseInstructorAuthority.ts`
- `tests/v528-profession-course-instructor-authority.test.mjs`
- `tests/v514-profession-course-offering-service.test.mjs`
- `tests/v515-profession-course-completion-issuance.test.mjs`
- `tests/v524-profession-course-offering-ui.test.mjs`

The V524 static authority-boundary assertion was updated to match the new current-world/current-character resolver signature and to assert the service gates. This was a test-contract correction; the V528 runtime checks remain the source of authority.

## Verification

- GitHub Actions Run **#1351** / run ID `52384351076`: **success**, 171/171 workflow steps, 0 failures.
- Dedicated V528-01, V514 Offering service, V515 receipt issuance and V524 UI-boundary steps all passed in the same full workflow.

## Remaining PRE-09 work

V528-02 closes only instructor authority on the existing Course lifecycle. It does not close:
- Tool ownership/possession and consumption/use evidence;
- Facility instance, ownership, availability and access evidence;
- NPC autonomous enrollment, scheduling, attendance and learning execution;
- full browser/IndexedDB E2E and long-run archive recovery.

Do not rebuild the Course Offering/Receipt/Career Grade engines or create a parallel instructor identity store. Missing resource evidence must remain UNKNOWN.
