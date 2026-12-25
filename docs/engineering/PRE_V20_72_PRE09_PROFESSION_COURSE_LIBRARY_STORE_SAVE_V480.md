# PRE-09/V480 — Profession Course Library WorldStore and SaveBundle Integration

## Unit identity

- Unit: `PRE-09/V480`
- Parent: `de69960a4d4a69eedc67b24086dd6ea08552b513da7e74957aab9a487723dfb4`
- Branch: `feature/pre-01-02-technique-progression`

## Delivered

- Persists the versioned Profession Course Definition library inside the existing `visualNovelWorldState_v2` store; no separate storage silo is introduced.
- Adds WorldStore create, atomic bulk-create, update, duplicate and retire commands using the V479 typed course domain rules.
- Every mutation uses `commitWorldCommand`, optimistic course-library and Profession Definition Library revision checks, and persisted readback validation.
- Adds corresponding `GameCommandType` variants for all five operations.
- SaveBundle validates every course version against the exact historical Profession Definition ID/version snapshot it pins. Profession snapshots remain resolvable because the existing profession library is append-only.
- Saves without `professionCourseLibrary` remain compatible. A present malformed or profession-detached course catalog is rejected on import/export.

## Protected boundaries

Course definitions do not become live classes, enrollment records, attendance, tuition payments or completion receipts. Existing FactionLearningOffer and `studyFactionOffer` remain unchanged. No Character skill or qualification is awarded, and no school/building is instantiated.

## Verification

Adds `test:v480-profession-course-library-world-store-save`, covering authoritative command/API wiring, revision/readback guards, course catalog SaveBundle roundtrip, legacy field omission and malformed-state rejection.
