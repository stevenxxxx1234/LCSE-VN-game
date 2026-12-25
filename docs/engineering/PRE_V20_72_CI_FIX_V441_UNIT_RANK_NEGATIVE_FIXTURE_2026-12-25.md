# PRE-V20.72.0 CI repair — V441 UnitCohort rank negative fixture

Date: 2026-12-25
Branch: `feature/pre-01-02-technique-progression`
Parent checkpoint: `c2e8282c7b476429abe619154ddb921f5af4280699c3b9e634816ac609d5c571`

## Failure

GitHub Actions run 51701744031 passed full TypeScript, production build, V387–V440, and the V441 member checks, then failed at the UnitCohort military-rank distribution negative assertion.

## Root cause

The fixture's UnitCohort has `count === 10`. The negative case replaced `militaryRankDistribution` with `{ 1: 10 }`, which is a valid distribution totaling exactly ten. The validator correctly accepted it; the test incorrectly expected a total-mismatch error.

## Repair

Change the invalid fixture to `{ 1: 9 }`, totaling nine against the required ten. Only the test fixture and this report change. The UnitCohort domain contract and production rules are untouched.

## Verification

Rerun the complete workflow at the new HEAD. Confirm all V441 validations and then V443–V445 plus protected regressions. A valid distribution must remain accepted and a real count mismatch must be rejected.

## Status

`UNIT_RANK_NEGATIVE_FIXTURE_CORRECTED / CI_PENDING`; no phase acceptance implied.
