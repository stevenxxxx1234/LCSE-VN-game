# PRE-FIX-REL-03 — V226 world.advance source guard

- Owner: PRE-FIX-REL-03 (static regression harness correction).
- Evidence: CI run `53065942702` passed TypeScript, production build, async mutation audit and preceding tests, then failed at `tests/v226-p1ab-source-guards.test.mjs:33`.
- Baseline comparison: `services/actionHandler.ts` is byte-identical between immutable baseline `a5bd4487...` and current branch.
- Root cause: source guard required a one-line `beforeExecute` body and a two-argument helper call. The current source uses a multiline callback and passes the third options object for `emitNarrativeWorldEvents`.
- Repair: use a structural regular-expression assertion for the awaited world tick inside `beforeExecute`, preserving the ordering boundary before `mutate`.
- Scope: test + report + issue register only; no gameplay/runtime behavior changed.
- Acceptance: full suite and browser CI remain pending.
