# PRE-V20.72.0 CI repair — V444 Character snapshot projection source guards

Date: 2026-12-25
Branch: `feature/pre-01-02-technique-progression`
Parent HEAD: `18ea8ea359d4021cde980c35cd945eebdaa2583e23f90fb2d111312a5c40a361`
CI run: `51708278085` (#753)

## Failure

After the V444 negative-case expected error code was corrected, V441 and V443 passed and V444 reached its final source-contract assertions. The test then failed on a regex that expected a direct shallow copy such as `description: snapshot.description`.

## Root cause

The production materializer deliberately normalizes these snapshot fields through its domain pipeline:
- `description` is assigned from `assertWorldTextAllowed(characterSnapshot.description, '角色简介')`.
- `personalityTraitsText` and `motivation` are passed through the same world-text content policy.
- `preferences` are restored by `normalizeMemberProfilePreferences(characterSnapshot)`.

The static assertions still described an older direct-copy implementation. They did not reflect the current source contract.

## Repair

Change only those four source assertions to verify the exact current policy-normalized projection expressions. This is stricter about the required provenance and preservation path and does not reduce the runtime assertions or remove any content policy.

No production service, input validation, Character snapshot completeness, world content policy, transaction, readback, rollback, A/B/C semantics, dual-mode behavior, or save compatibility code changes.

## Verification

Rerun the full blocking workflow at the new HEAD. V444 must pass all runtime, rollback, snapshot and source-contract assertions, followed by V445 and protected regression suites.

## Status

`SOURCE_GUARDS_ALIGNED_WITH_CANONICAL_PROJECTION / CI_PENDING`; no PRE-stage or V444 acceptance is implied until the full test step passes.
