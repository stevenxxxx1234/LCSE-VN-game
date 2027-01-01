# PRE-FIX-U04 / V556 — Strict typing for nested faction catalog canonicalization

- Unit: PRE-FIX-U04; existing faction technique catalog owner, no parallel service.
- Triggering commit: e945e1a3b51b5a4c79bf41569e52f20dac9d1a80aa76f22f5b874a0dd200448a.
- Failed workflow: run 53077831993, job 164371855299.

## Reproduced blocker

The full remediation workflow stopped at the strict TypeScript gate with TS7006 at `domain/factionTechniqueCatalogRules.ts:403:40`: nested `city` callback parameter implicitly had type `any`. Production build, regression suite and browser acceptance were consequently skipped. Baseline branch verification and dependency installation passed.

## Minimal correction

Explicitly type the nested city callback as `Country['cities'][number]`, reusing the authoritative geographic model type. No catalog semantics, faction matching, canonicalization, persistence, player permissions or game rules are changed.

## Verification

The same full workflow must rerun against the new commit. Closure is conditional on strict typecheck, production build, full regression and browser acceptance passing; this correction alone does not close U04 or stage acceptance.
