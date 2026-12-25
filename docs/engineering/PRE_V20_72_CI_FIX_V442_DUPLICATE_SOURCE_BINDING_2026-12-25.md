# PRE-V20.72.0 CI repair — V442 test source binding collision

Date: 2026-12-25
Branch: `feature/pre-01-02-technique-progression`
Parent HEAD: `4ebd4f493dfc393392b1d2d383686901b1d26889b1597a5f9266c17a6bb3b45b`
CI run: #768 `51712155059`.

## Failure

The V442 TerritoryPopulation model and the first runtime service assertions passed. Node then failed to parse `tests/v442-territory-population-service.test.mjs` with `SyntaxError: Identifier 'source' has already been declared`.

## Root cause

The test has a top-level `const source` for the service transpilation setup and a second top-level `const source` for static source-contract checks. ES modules reject duplicate lexical declarations before the static guard can execute. This is a test-scope naming collision, not a TerritoryPopulation runtime defect.

## Repair

Rename the later binding to `populationServiceSource` and update the references in that final static guard only. Production domain validation, population data, governance authorization, Census accounting, Country/City migration and save compatibility are unchanged.

## Verification

The new HEAD reruns the full blocking workflow. Both V442 model/service tests must pass before V443–V450 and protected regressions can be certified.

## Status

`TEST_SOURCE_BINDING_COLLISION_FIXED / CI_PENDING`; no PRE-07 or pre-stage acceptance is implied.