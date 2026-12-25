# PRE-V20.72.0 CI repair — V441 duplicate test binding

Date: 2026-12-25
Branch: `feature/pre-01-02-technique-progression`
Parent checkpoint: `e704dde378610f77ea8d648989e083ee9512a08f32c3426709cd61d2eee0deb7`

## Failure

GitHub Actions run `51699959784` passed the full TypeScript check and production build, then failed at `test:v441-member-military-cohort-models` before test assertions executed.

Node reported `SyntaxError: Identifier 'unitContext' has already been declared` at the second declaration in `tests/v441-member-military-cohort-models.test.mjs`.

## Root cause and repair

The test had already declared the reusable `unitContext` for V443 UnitCohort selection. A later V441 negative-validation section repeated the same constant declaration. The second redundant declaration was removed; all following assertions continue to use the earlier identical binding.

Only the V441 test file changed. No domain validation, military cohort rules, authorization, production services, persistence, dual-mode behavior, relationships, or content policy changed.

## Verification

The full blocking workflow must be rerun at the exact new HEAD. V441 assertions, V443 selection, V444 materialization and protected regressions must all pass before this CI checkpoint is certified.

## Status

`DUPLICATE_TEST_BINDING_REMOVED / CI_PENDING`. This does not accept V441, PRE-07 or the preparatory stage.
