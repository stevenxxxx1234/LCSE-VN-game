# PRE-V20.72.0 / PRE-10 — V462A per-round strategy storage contract

## Starting checkpoint

Parent: `b91ae3dc96f5bd2f0cf3031ac347d2b23e53172cfa6be32a4cc4b73d97e4a90a` (V461 round continue/finish decision state machine; Actions #803 passed all 85 steps, including V456–V461 and existing game-wide regressions).

## Requirement

After the player confirms continue, the next round needs a new independent strategy draft with the same optional branches as round 1. Each round has its own lock and cannot overwrite the prior round's locked choices.

## Implementation

- Expands the existing strategy `round` discriminator to 1–7.
- Adds optional `roundProgress.roundStrategies` for rounds 2–7. Round 1 remains at `playerInterview.strategy`, so old V455/V456/V459/V460 saves need no migration.
- Extends the existing protagonist-only `savePlayerJobInterviewStrategyForAdmission` input with optional `roundNumber`; omitted continues to mean round 1.
- Round 2–7 saves require: interview still in progress; prior result explicitly continued; `nextRoundNumber` equals the requested round; `currentRound` is exactly one less; and round history count matches the completed scene history.
- Draft revisions replace only the same round's unlocked draft. A locked round strategy cannot be overwritten, and a different round's record is never mutated.
- The existing identity, selected interviewer adult/life, content-policy, item global-ownership, wallet-balance, branch lock and final lock confirmation checks remain in place.
- The authoritative mutation rechecks source fingerprint, interview revision, round progress revision, next-round eligibility and the prior per-round strategy snapshot before writing; it reads the new strategy back from the correct store location.
- Idempotent replay resolves the requested round strategy rather than always replaying round 1.
- No items or money are transferred; round history records strategy intent only.

## Verification

Adds `test:v462a-player-interview-round-strategy-storage` to the blocking PRE-01/02 workflow. It checks backward-compatible data shape, next-round gate, per-round save/lock isolation, revision/fingerprint revalidation, idempotent readback and no early transfer.

## Status

`IMPLEMENTED / BLOCKING_CI_PENDING / V462_IN_PROGRESS`. V462B extends the existing V456 assessment service and UI to evaluate each newly saved round strategy against fresh current relation/profession evidence. V463 then reuses the existing V458/V459 scene dispatcher and transaction for rounds 2–7.


CI #805 compile repair: the write transaction now explicitly rejects a missing `playerInterview` before constructing either the round-one or later-round update. This narrows the optional persisted record at the mutation boundary without a type assertion.


CI #806 test-scope correction: the `roundNumber` input is declared in `SavePlayerJobInterviewStrategyInput` immediately before the exported method, so its assertion now reads the whole service source rather than the function-body slice. No production behavior changed.
