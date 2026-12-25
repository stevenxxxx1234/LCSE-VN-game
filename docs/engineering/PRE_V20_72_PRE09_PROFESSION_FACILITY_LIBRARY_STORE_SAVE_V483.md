# PRE-09/V483 — Profession Facility Blueprint WorldStore and SaveBundle Integration

## Unit identity

- Unit: `PRE-09/V483`
- Parent: `884193c9eb5cf1a0afc87183343de1f95ae3e25177fd973d59442de76f1c2a5e`
- Branch: `feature/pre-01-02-technique-progression`

## Delivered

- Persists `professionFacilityLibrary` inside the existing `visualNovelWorldState_v2` world state.
- Adds WorldStore create, atomic bulk-create, update, duplicate and retire operations using the V482 typed catalog rules.
- Each mutation runs through `commitWorldCommand`, checks both facility-library and Profession Definition Library revisions, reruns the domain rules against the latest snapshots, and validates persisted readback.
- Adds five corresponding GameCommand types.
- SaveBundle validates every facility definition against its exact pinned Profession Definition snapshot. Legacy saves omitting the optional facility catalog remain valid; malformed present catalogs are rejected.
- Reset initializes an empty facility definition override catalog; no facility instance or map location is invented.

## Preserved boundaries

This stores blueprints only. It does not construct a building, create a school or room, assign an address/MapNode, set faction ownership, hire personnel, start a course, enroll learners, spend resources, grant skills or issue qualifications. A future spatial-world instance authorization gate must precede activation.

## Verification

Adds `test:v483-profession-facility-library-world-store-save`, covering authoritative WorldStore CRUD/bulk command wiring, optimistic revisions, readback, SaveBundle roundtrip, legacy omission and malformed-state rejection.
