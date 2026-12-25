# PRE-V20.72.0 CI repair — V444 lifespan UI source guard

Date: 2026-12-25
Branch: `feature/pre-01-02-technique-progression`
Parent HEAD: `98e7701caaca916ee0ba44b6cc40146576fa8089a30b62dff3e07df58e5d30b5`
Observed CI: run `51709020556` (#755), V444 test step.

## Failure

All earlier V441 and V443 tests passed; V444 runtime, Character profile, inventory ownership and transaction rollback assertions reached the final static UI source checks. The test failed only because it expected the literal UI phrase `寿命按现有数值规则计算`.

## Root cause

The current materialization panel uses a more explicit explanation:
`总寿命由现有修为、延寿加成与装备/技能规则计算；延寿历史按现有记录结构原样保留。`
This says the same intended contract and is stronger about the actual inputs to the game's existing lifespan calculator. The production materializer invokes the existing `calculateLifespan(candidate)` rule; it does not inject a fixed lifespan. The test's exact wording was stale.

## Repair

Change only the expected source phrase in the V444 test to the exact current panel copy. No production code, numeric rules, UI behavior, lifespan history, Character snapshot, cohort count, transaction or rollback changes.

## Verification

The newer HEAD will rerun full TypeScript, production build and all PRE-01/02 blocking regression steps. V444 must pass its complete runtime and source checks; V445–V447 and protected existing regressions must pass before the checkpoint is CI-verified.

## Status

`LIFESPAN_UI_SOURCE_GUARD_ALIGNED / CI_PENDING`; no V444 or pre-stage acceptance is implied.
