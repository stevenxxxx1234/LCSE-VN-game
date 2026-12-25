# PRE-V20.72.0 CI repair — V441 aptitude distribution negative fixture

Date: 2026-12-25
Branch: `feature/pre-01-02-technique-progression`
Parent checkpoint: `c3de94f194c3357cfe3c40efacfbc8e218cb9843e8a89d38123f6a2ce8715039`

## Failure observed

GitHub Actions run 51701365415 completed full TypeScript checking, Vite production build, V387–V440 checks and then failed V441 at the assertion labelled “all 14 aptitudes are tracked and each profile sums to cohort count”.

## Root cause

The negative test replaced the member cohort's `thunderAffinity` aptitude histogram with `{0:0, 1:0, 2:0, 3:3}`. The cohort count is 3, so this was a valid histogram and should not have caused a validator error. The test was incorrectly presenting valid data as an invalid distribution.

## Repair

Change that one negative fixture to `{0:0, 1:0, 2:0, 3:2}`, deliberately totaling 2 rather than the expected 3. The assertion continues checking the exact existing validator error identifier. Production aptitude validation and the fourteen-aptitude model remain unchanged.

## Verification

Rerun the complete PRE-01/02 workflow at the new HEAD. Confirm V441, V443, V444, V445 and all mode/content/NPC/persistence regressions. Any further failure must be fixed at its owning contract, not by weakening domain validation.

## Status

`APTITUDE_NEGATIVE_FIXTURE_CORRECTED / CI_PENDING`. This does not accept PRE-07 or the preparatory phase.
