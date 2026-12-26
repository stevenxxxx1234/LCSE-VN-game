# PRE-09/V514-01：Profession Course Offering World Persistence Boundary

## Unit identity

- Unit: `PRE-09/V514-01`
- Scope: authoritative world-owned Offering/Session state persistence, SaveBundle validation/roundtrip, and TurnTransaction rollback capture/restore boundary.
- Reuses: V511 completion evidence/Character ledger, V512 Offering/Session domain rules, V513 Character-owned career grade.
- Explicitly does not create another course catalog, completion ledger, enrollment ruleset, or career-grade ledger.

## Changes

1. `WorldStore.professionCourseOfferingState` is a single versioned state initialized by `createEmptyProfessionCourseOfferingStateV1`; Zustand persistence keeps it inside the existing `visualNovelWorldState_v2` envelope.
2. SaveBundle validates Offering/Session state against exact historical course and profession definition versions. Turn-history import preflight validates each captured Offering state against the same saved definition histories before IndexedDB writes. Missing pinned definitions fail closed; old saves without the optional state remain compatible.
3. Turn snapshots capture the Offering/Session state. Restore validates the snapshot against the still-persisted pinned definition histories before any live store is mutated, then restores the state in the same WorldStore rollback operation.
4. CI adds a blocking V514-01 test for valid state, SaveBundle replacement roundtrip, corrupt-state rejection, legacy compatibility, and snapshot/store wiring.

## Important boundaries

- This unit persists the V512 state; it does not yet expose authoritative user-facing mutation commands.
- Instructor identity/authorization, enrollment evidence materialization, cross-Store completion receipt issuance, and enrollment closure remain for V514-02.
- Required book/tool ownership and facility access are not inferred from catalog references; absent authoritative evidence remains UNKNOWN.
- No change to Story/Erotic mode semantics, relationship ownership, or content policy.

## Verification

The blocking CI run for this unit is the first full workflow containing `test:v514-profession-course-world-persistence`. This report must be updated with the resulting run ID and step result before V514-01 is marked CI-closed.
