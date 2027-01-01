# PRE-FIX-REL-02 — Correct async mutation source audit

- Owner: PRE-FIX-REL-02 (regression harness correction; does not overlap U01–U10 feature ownership).
- Evidence: CI run `53065540323` passed full TypeScript check and production build, then failed at `test:v221-await-context` with 37 findings.
- Baseline comparison: `domain/gameCommand.ts`, `services/authoritativeMutation.ts`, and `tests/scan-await-context.cjs` are byte-identical between immutable baseline `a5bd4487...` and the remediation branch. The baseline `GameCommandExecutor` already has `executeAsync`; `executeAuthoritativeMutation` calls it and the executor awaits the handler before worldVersion advancement and commit journaling.
- Root cause: the old scanner still enforced the pre-async-executor contract (all mutate callbacks synchronous, all async store calls forbidden inside mutate). This contradicted the actual command contract and generated false positives for established async workflows.
- Repair: keep invalid await-context checks; accept async mutate handlers when async store writes are awaited or returned; continue rejecting async writes inside synchronous mutate callbacks and un-awaited async store writes.
- Scope: test scanner + report + issue register only. No production code, authoritative state, gameplay rules, dual-mode behavior or content policy changed.
- Acceptance: full aggregate regression, dedicated unit suites and browser acceptance still pending.
