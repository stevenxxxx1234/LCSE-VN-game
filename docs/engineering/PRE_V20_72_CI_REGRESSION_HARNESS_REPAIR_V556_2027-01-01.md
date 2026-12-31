# PRE-V20.72 CI regression harness repair — V556

- Scope: update an existing integration test whose source assertion had not been updated after the dual-cultivation scene integration added a second, segment-scoped world-advance idempotency branch.
- Production code unchanged.
- Observed failing test: `test:v255c-payroll-integration`, assertion expected the old single-branch `world.advance` command-ID expression.
- Current production behavior intentionally has two valid branches: a segment-scoped `world.advance:dual-cultivation:<segmentId>` for dual-scene settlement and the original deterministic `options.commandId || world.advance:<worldVersion>:<fromHours>:<hours>` fallback for ordinary world advances.
- Updated the test to assert both branches and the existing `advanceTimeAndWorldCore` execution inside the authoritative `beforeExecute` hook.
- This is a stale test-contract correction, not a production behavior change or a weakening of payroll transaction invariants.
- Next acceptance run must continue the full aggregate suite; additional stale test assertions, if any, must be reconciled with current production behavior before any issue is declared closed.

- Follow-up refinement: the hook assertion now permits the production code's multiline `beforeExecute` body while still requiring `advanceTimeAndWorldCore` to be invoked inside that authoritative transaction hook.
