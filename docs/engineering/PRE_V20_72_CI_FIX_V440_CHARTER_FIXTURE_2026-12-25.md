# PRE-V20.72.0 CI repair — V440 Country charter fixture

Date: 2026-12-25
Branch: `feature/pre-01-02-technique-progression`
Parent checkpoint: `834425614513006b7f9ebe79edc58be3dd8158ef0b3c57a4e675cece8e52362d`

## Failure observed

GitHub Actions run `51691018476` (run 739) failed in `test:v440-territory-political-identity-handover` at the first call to `initializeTerritoryState`. The production service rejected the fixture with `TERRITORY_STATE_COUNTRY_CHARTER_GOVERNMENT_INVALID`.

## Root cause

V437 intentionally made the Country governance charter point to exactly one Faction that is directly registered on the Country root and has `organizationType === 'government'`. V440's test fixture declared a `territorialGovernance.governingFactionId` but its shared faction factory omitted `organizationType` for every faction. The fixture therefore contradicted the V437 domain contract.

The production check is intentional and protects the distinction between root government authority and other Faction identities. It must not be weakened to accommodate an invalid test fixture.

## Change

Only `tests/v440-territory-political-identity-handover.test.mjs` is changed. The fixture factory now declares the charter Faction as `government` and the other test Factions as `association`. No production source, authorization rule, save schema, dual-mode behavior, relationship authority, or content policy is changed.

## Required verification

The PRE-01/02 workflow must be rerun on the exact resulting commit. The run must pass V437–V444 and the full workflow's TypeScript/build/protected regressions before this checkpoint is marked CI-verified. Any later failure must be triaged against its actual owning invariant; do not weaken the Country charter checks or silently infer a government Faction.

## Status

`TEST_FIXTURE_CORRECTED / CI_PENDING`. This repair does not mark V440, PRE-07, or the complete PRE-01–PRE-12 stage accepted.
