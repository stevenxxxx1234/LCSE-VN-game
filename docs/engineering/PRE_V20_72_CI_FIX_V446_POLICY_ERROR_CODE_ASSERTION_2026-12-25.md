# PRE-V20.72.0 CI repair — V446 global content-policy error assertion

Date: 2026-12-25
Branch: `feature/pre-01-02-technique-progression`
Parent HEAD: `91120bd5affc43fedc200bf0e8d32c412b01c91ed5b0a3d146e64307ec87faf6`
CI run: #760 `51710532898`.

## Root cause

The V446 negative content test correctly caused `assertWorldTextAllowed` to reject a prohibited candidate description. However, it expected the internal code string `WORLD_CONTENT_POLICY_VIOLATION` to be present in the thrown error's message. The existing policy error carries this value in its structured `code` property; the human-readable message contains the offending terms and the policy explanation instead.

## Repair

Change only the test matcher to assert `error.code === 'WORLD_CONTENT_POLICY_VIOLATION'`. This continues to verify the exact policy classification without coupling the test to localized error wording.

No production policy, prohibited-term list, candidate schema, provider prompt or world-write behavior changes.

## Verification

The complete blocking workflow is rerun at the new HEAD. V446 must pass, followed by V447–V450 and all existing technique/NPC/two-mode/persistence gates.

## Status

`STRUCTURED_POLICY_ERROR_ASSERTION_ALIGNED / CI_PENDING`; no PRE stage acceptance is implied.