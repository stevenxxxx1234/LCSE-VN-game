# PRE-07/V535 — Authoritative WorldStore Cohort Graph Write Gate

## Root cause and scope

V533 validates Cohort graphs before initial-faction snapshot capture and template-world construction. V534 validates them at SaveBundle import/export preflight, historical TurnSnapshot preflight and Undo/applySnapshot restore. A separate authoritative country mutation path remained: `useWorldStore._internal_setCountries` sanitizes faction content and normalizes world IDs, then commits `world.countries.set`, but did not call the existing Cohort graph validator. A malformed MemberCohort/UnitTemplate/UnitCohort graph could therefore reach the live WorldStore through a non-template world edit even though the snapshot and persistence boundaries were guarded.

## Implementation

- Reuses `validateFactionCohortWorldGraph`; no new Cohort model, schema, service or duplicate validator is introduced.
- Validates the complete normalized country/faction graph after `normalizeWorldGraphIds` and before starting the authoritative `world.countries.set` command.
- Revalidates the same graph inside the command commit callback immediately before `set({ countries: normalizedCountries })`, preserving fail-closed behavior at the actual write boundary.
- Legacy factions without optional Cohort arrays remain valid. Existing MemberCohort, UnitTemplate and UnitCohort semantics and A/B/C identity separation are unchanged.
- The existing B01 Chromium/IndexedDB harness additionally calls the production `_internal_setCountries` action with a malformed graph and verifies rejection leaves both live countries and WorldStore version unchanged.

## Verification

- `tests/v535-faction-cohort-world-store-write-gate.test.mjs` checks the authoritative preflight/commit ordering and exercises the canonical validator against legacy, malformed MemberCohort and malformed UnitCohort graphs.
- The dedicated browser workflow runs the extended real Chromium B01 harness against the production Vite app and IndexedDB-backed WorldStore.
- The full PRE workflow includes the V535 Node gate and TypeScript compilation.

## Requirement boundary

This closes the PRE-07 Cohort graph's authoritative WorldStore write boundary. It does not implement V20.77 military recruitment, training, salary/maintenance, equipment/medicine consumption, casualties, battle contribution or war runtime; those remain later-stage requirements.

**Status at 2026-12-30:** IMPLEMENTED / BROWSER_CI_VERIFIED (active-branch Chromium Run #28 `52772329180` exercises the production WorldStore write gate in the shared B01 harness) / FULL_PRE_CI_RUNNING. Run #1475 is currently at step 140; the V535 full workflow gate is step 182 and remains pending.