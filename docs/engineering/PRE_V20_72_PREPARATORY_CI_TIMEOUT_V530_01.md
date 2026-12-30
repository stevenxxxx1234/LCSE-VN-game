PRE-stage/V530-01 — Full regression workflow execution budget

Date: 2026-12-30

Scope

Keep the existing ordered PRE-01—PRE-12 verification workflow intact while giving the complete gate enough wall-clock budget to finish. This unit changes only the GitHub Actions job timeout from 60 to 120 minutes.

Evidence and rationale

Run #1436 (52510924651) was cancelled at the 60-minute boundary. Before cancellation, the production PRE-11/V529-01—06 long-cruise integration step had completed and printed PASS for all six sub-units; cancellation occurred in a later regression step. This is a workflow wall-clock cutoff, not a V529 test failure.

Change

.github/workflows/verify-pre-01-02-technique.yml now declares timeout-minutes: 120. All existing test commands and order remain unchanged. No game behavior, simulation budget, LOD rule, task budget, or content policy is modified.

Acceptance

- Existing workflow definition remains the single authoritative PRE regression gate.
- No test is removed or weakened.
- A full run under the new timeout must complete before this unit can be marked CI_VERIFIED.

Status: IMPLEMENTED / CI_PENDING. Run #1437 (52648214358) is the first run using the 120-minute budget; Run #1439 (52650123516) is queued after V530-02 commits.