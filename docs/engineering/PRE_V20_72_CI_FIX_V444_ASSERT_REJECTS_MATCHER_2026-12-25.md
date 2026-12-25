# PRE-V20.72.0 CI repair — V444 rejection assertion matcher

Date: 2026-12-25
Branch: `feature/pre-01-02-technique-progression`
Parent repository HEAD: `bb105a8a4322085f29cb827a62b26e29ddcec1ec9335de40079395486d44a9e0`
Latest completed CI at diagnosis: run `51704668127` (#751), failing only in the V444 test step after V441 and V443 passed.

## Observed failure

The V444 missing-body-type negative case correctly rejected materialization, but the test then asserted against the return value of `assert.rejects()`:

```js
const invalidSnapshotError = await assert.rejects(operation);
assert.match(String(invalidSnapshotError), /BODY_TYPE_SNAPSHOT_REQUIRED/);
```

Node's `assert.rejects` resolves successfully with `undefined` when the rejection matches; it is not an API that returns the caught error. The failure was therefore in the test assertion protocol, not the materialization service's snapshot guard.

## Repair

Pass the expected rejection expression directly to `assert.rejects(operation, /BODY_TYPE_SNAPSHOT_REQUIRED/)`. This retains the exact error-code assertion and confirms the operation is rejected for the expected reason.

Only `tests/v444-member-cohort-materialization.test.mjs` changes. No production source, membership policy, Character identity, cohort accounting, permissions, inventory, transaction or rollback logic changes.

## Verification

The complete PRE-01/02 workflow is triggered by this test-file change. V444 must pass, then V445 and protected technique/NPC/two-mode/persistence regression gates must also pass before this work unit is marked CI-verified.

## Status

`NEGATIVE_ASSERTION_PROTOCOL_FIXED / CI_PENDING`; no V444, PRE-07 or preparatory-stage acceptance is implied.
