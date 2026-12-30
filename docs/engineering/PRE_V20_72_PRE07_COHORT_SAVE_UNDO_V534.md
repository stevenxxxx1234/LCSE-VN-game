# PRE-07/V534 — Cohort SaveBundle, History and Undo Restore Validation

## Scope and gap

V441 defines the MemberCohort, UnitTemplate and UnitCohort graph validator, but the current SaveBundle import and TurnTransaction restore paths did not invoke it. A malformed Cohort graph could therefore survive main-save or historical-snapshot preflight and reach a restore boundary even though the model-level validator existed.

## Implementation

- Main SaveBundle preflight now validates the complete Faction Cohort graph after existing organization-reference closure and before the imported data is returned for IDB replacement.
- Every historical TurnSnapshot in SaveBundle history is independently validated against its own world.countries graph.
- TurnTransaction applySnapshot validates the Cohort graph after existing organization references and before ECS hydration or any live Store write.
- TurnSnapshotContract is intentionally unchanged: full Cohort graph scans are not added to every ordinary snapshot capture or WorldTick.
- Legacy Factions without optional cohort arrays remain valid; no data is synthesized, migrated or rewritten by this validation-only unit.

## Verification

- Dedicated test covers valid and legacy graphs, malformed MemberCohort/UnitTemplate/UnitCohort in the main SaveBundle, malformed history snapshots, and the Undo pre-write ordering guard.
- The existing V372 transaction harness now stubs the Cohort validator only for its intentionally empty world fixture; the dedicated V534 test exercises the real validator and all malformed graph cases.
- The test also asserts the ordinary TurnSnapshot shape contract remains free of the full-world scan.
- Full TypeScript check and the PRE workflow execute the new test.

**Status at 2026-12-30:** IMPLEMENTED / FULL_PRE_CI_RUNNING. Run #1475 is currently at step 140; the V534 full workflow gate is step 181 and remains pending.