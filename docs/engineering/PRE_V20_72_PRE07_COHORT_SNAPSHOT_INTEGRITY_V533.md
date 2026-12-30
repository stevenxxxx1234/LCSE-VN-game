# PRE-07/V533 — Initial Faction Snapshot Cohort Graph Integrity

## Scope and root cause

V441 already defines and validates MemberCohort, UnitTemplate and UnitCohort. Initial-faction snapshots cloned the complete Faction payload (so cohort arrays were already included in the snapshot hash), but capture did not validate the complete source-world Cohort graph. The template-to-world path also accepted a hash-valid snapshot without validating the assembled Cohort references. This was a persistence/rehydration boundary gap, not a reason to create another Cohort model.

## Implementation

- createInitialFactionSnapshot now requires the complete current worldCountries graph, validates it through the existing validateFactionCohortWorldGraph, and resolves the source Faction by stable FactionId from that validated graph before capture.
- FactionScreen passes the complete pending world (next), so the edited faction and sibling/branch references are validated together.
- templateToCountries validates the assembled Cohort graph after faction placement in both the no-map-region and full region-tree paths, before returning a world that can be committed to stores.
- Existing snapshots continue to store the cohort arrays inside the Faction payload and snapshot hash; this unit adds validation, not a parallel snapshot representation.
- Legacy factions/templates without optional cohort arrays remain valid. No automatic cohort creation, individual soldier Character generation, population/member double-counting, or changes to B/C/A identity semantics are introduced.

## Requirement boundary

This closes the PRE-07 initial-faction snapshot capture and template rehydration integrity slice. V20.77 requirements such as military recruitment, training, salary/maintenance charging, equipment/medicine consumption, casualties, battle contribution and war runtime are deliberately not implemented here; they belong to the later V20.77 stage, not this preparatory unit.

## Verification

- Extends the existing V509/V510 snapshot test fixtures; no duplicate snapshot test harness is introduced.
- Verifies valid empty cohort collections are preserved and hash-valid, malformed MemberCohort/UnitCohort payloads fail closed at capture, and both template construction branches validate before world commit.
- Full TypeScript check and the existing V510 workflow gate cover the production integration.

**Status at 2026-12-30:** IMPLEMENTED / BROWSER_CI_VERIFIED (active-branch Chromium Run #28 `52772329180` covers the shared B01 harness) / FULL_PRE_CI_RUNNING. Run #1475 is currently at step 140; V533's full workflow gate is step 180 and remains pending.