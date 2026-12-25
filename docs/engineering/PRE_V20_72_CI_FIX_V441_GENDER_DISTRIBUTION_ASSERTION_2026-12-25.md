# PRE-V20.72.0 CI repair — V441 gender distribution assertion

Date: 2026-12-25
Branch: `feature/pre-01-02-technique-progression`
Parent checkpoint: `f5d34323c36417be4f36aef825c015a0e5f3af29013bca6454b439cfafa2fd3a`

## Failure

The V441 test runner passed the duplicate declaration fix and B-layer rank-distribution negative case, then failed the count-mismatch case at line 401.

## Root cause

The test changed a valid MemberCohort's total count from 3 to 4, but expected the historical misspelled error identifier `FACTION_MEMBER_COHORT_GENDER_DISTRIBUTION_TOTAL_MISMATCH`. The actual validator consistently uses `validateCountMap(..., 'MEMBER_GENDER', ...)`, which yields `FACTION_COHORT_MEMBER_GENDER_DISTRIBUTION_TOTAL_MISMATCH`. The preceding test that mutates the gender bucket already expected the correct identifier.

## Repair

Only the assertion's expected error string was corrected to the actual validator contract. Production validation and its semantics are unchanged.

## Verification

Re-run the full blocking workflow on the exact new HEAD. V441 must pass all unit-template/cohort, distribution and world-graph cases; then V443–V445 and existing protected regressions must pass.

## Status

`ASSERTION_IDENTIFIER_CORRECTED / CI_PENDING`. No PRE acceptance is implied.
