# PRE-V20.72.0 CI repair — V444 body-type snapshot error assertion

Date: 2026-12-25
Branch: `feature/pre-01-02-technique-progression`
Parent HEAD: `d8a865d79ec2bd658495f4d76f780c9dc354e62cc4aeee301115820ec75bd003`
CI: run `51707819244` (#752), exact parent HEAD.

## Observed failure

The previous V444 test change correctly used `assert.rejects(operation, regex)`; the operation rejected before writes as intended. The test's expected token was still stale: it expected `BODY_TYPE_SNAPSHOT_REQUIRED`, while the domain service's current stable error code is `FACTION_MEMBER_COHORT_MATERIALIZATION_REQUIRES_BODY_TYPE_SNAPSHOT`.

## Repair

Only the expected error identifier in the V444 negative test is changed to the exact identifier thrown by `assertMaterializableMemberProfile`. This preserves strict rejection behavior and still tests that a missing body-type snapshot fails closed.

No production code, snapshot completeness rule, content policy, Character lifecycle, cohort count, membership, employment, transaction or rollback behavior changes.

## Verification

The full PRE-01/02 workflow is rerun at the new commit. V444 must pass; then V445 and protected regressions must pass before marking V444 verified.

## Status

`ERROR_IDENTIFIER_ASSERTION_ALIGNED / CI_PENDING`. This is a test-only repair; no PRE-stage acceptance is implied.
