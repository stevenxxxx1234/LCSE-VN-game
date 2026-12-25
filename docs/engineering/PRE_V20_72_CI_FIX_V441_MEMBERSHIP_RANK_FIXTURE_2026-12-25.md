# PRE-V20.72.0 CI repair — V441 membership-rank negative fixture

Date: 2026-12-25
Branch: `feature/pre-01-02-technique-progression`
Parent checkpoint: `731a5abed153b03c58dc589e5ffa35228f7833704ce0407e005cc239c09ef824`

## Failure

The re-run after removing the duplicate `unitContext` declaration reached V441 assertions and failed at the test labelled “B-layer membership tier distribution must sum to the cohort count”.

## Root cause

The negative fixture changed the rank distribution to `{ 1: 3 }` while the test cohort count was also 3. That distribution was valid and therefore could not be expected to trigger the total-mismatch validator. The test fixture did not actually violate the invariant it claimed to test.

## Repair

Change the test distribution to `{ 1: 2 }`, which accounts for only two out of three cohort members. The assertion still checks that the membership-rank distribution validator rejects the mismatch. This changes only test data; production validation is unchanged.

## Verification

Run the complete PRE-01/02 GitHub Actions workflow again at the new exact HEAD. V441 must then pass and subsequent V443/V444 and protected regression steps must remain green.

## Status

`NEGATIVE_TEST_FIXTURE_CORRECTED / CI_PENDING`. This does not mark V441 or PRE-07 accepted.
