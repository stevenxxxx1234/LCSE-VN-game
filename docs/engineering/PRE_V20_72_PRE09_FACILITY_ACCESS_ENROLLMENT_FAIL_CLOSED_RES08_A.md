# PRE-09/RES-08-A — Facility Access Fail-Closed Course Enrollment Boundary

## Unit identity and deduplication

- Unit: `PRE-09/RES-08-A`.
- This unit does not recreate V482/V483 Facility Blueprint catalog, WorldStore, or SaveBundle work.
- It does not overlap RES-07 physical portable Tool binding. It addresses the missing Character-bound Facility access evidence at the Course Offering enrollment boundary.

## Finding

V482/V483 intentionally model Facility blueprints, not real buildings or map locations. Their activation path remains gated on a future physical world-instance authorization model. The V514 Course Offering service can store Facility blueprint IDs on an Offering, but its enrollment evidence resolver has no physical Facility instance or Character-bound access source. A blueprint reference alone must not be interpreted as proof that a place exists, is available, or is accessible to a learner.

## Implementation

- `enrollmentEligibility` now returns UNKNOWN when `offering.facilityIds` is malformed or non-array.
- Any non-empty `offering.facilityIds` returns `UNKNOWN / FACILITY_ACCESS_EVIDENCE_NOT_MATERIALIZED`.
- The guard runs before the authoritative Offering mutation command is submitted. No enrollment record, command, evidence receipt or world-state write is produced.
- Existing offerings with an empty Facility reference list remain unchanged.
- The existing materialization helper no longer implies that Facility access has been resolved; the authoritative enrollment gate owns this boundary.

## Verification

- Extended existing test: `tests/v514-profession-course-offering-service.test.mjs`.
- The test injects a blueprint-only Facility reference into an existing Offering, verifies UNKNOWN and verifies the authoritative command count does not increase. It then restores the exact original Offering state and continues the existing positive Course lifecycle, Book and Tool evidence tests.
- Existing V514-03 npm/CI step is reused; no duplicate runner was created.
- Full verification: Run #1416 / `52452976415`, exact source HEAD `acbb291ed5996c24fe97698ced60d470bb7727cf87c1e72ff59da40454ebccbc`, step 143 PASS; full workflow **176/176 successful, 0 failures, 0 skipped**.

## Explicit remaining boundary

This unit is a fail-closed guard, not positive Facility evidence. It does not create or infer:
- physical buildings, rooms, schools or map locations;
- Facility ownership, legal owner, controller, operator or custodian;
- operating schedule, capacity availability or maintenance state;
- a Character's enrollment, qualification, organization approval or open-access right;
- spatial routing or travel.

Those require the V20.74 Spatial Graph and a physical Facility instance/access evidence model. PRE-09 remains OPEN until that later dependency is delivered and integrated. Do not promote a Facility blueprint to an active physical building as a shortcut.

**Status: CLOSED / CI_VERIFIED for PRE-09/RES-08-A fail-closed enrollment guard only. PRE-09 remains OPEN.**
