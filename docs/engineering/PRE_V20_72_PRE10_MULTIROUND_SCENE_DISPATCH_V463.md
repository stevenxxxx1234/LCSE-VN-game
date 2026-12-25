# PRE-V20.72.0 / PRE-10 — V463 multi-round scene dispatch and result binding

## Starting checkpoint

Parent: `8bd6b0093c8f865452f9c9c80da5e236371dbc5366ed6bb96b67faea2a500d98` (V462A strategy history and V462B round-specific assessment; Actions #807 passed the V462A path and #808 is the full V462B validation run).

## Requirement traced

PRE-10 pp. 45–47 requires each explicit Continue decision to lead through a new round's own strategy, strategy assessment and scene. The scene must use the current round's locked strategy and the existing selected interviewer mode. The asynchronous result must evaluate that exact scene/strategy pair, not reuse first-round scores. The seven-round cap and player Continue/finish decision remain authoritative.

## Implementation

- Extends the existing `startPlayerJobInterviewRoundForAdmission` with optional `roundNumber`; omitted means round 1 for legacy callers.
- A matching request ID replays its durable round receipt. A new rounds 2–7 scene is accepted only after explicit Continue, when the requested number equals `nextRoundNumber`, `currentRound` is one less, and the existing receipt count matches.
- Resolves the round-one strategy from the legacy field and later strategies from `roundProgress.roundStrategies`. Requires the exact locked strategy and a current pre-scene evaluation for that round.
- Uses the existing `dispatchGameAction` mode-aware route, frozen interviewer targets and the same `beginTurnTransaction` / `onNarrativePrepared` / authoritative scene-receipt commit / rollback flow.
- The first round initializes progress as before. Later rounds append the receipt to the same history, advance `currentRound`, clear `nextRoundNumber`, set `awaiting-round-result`, and bump progress/interview revisions. Earlier receipts, decisions and strategy records remain intact.
- The existing async result resolver now selects the strategy/evaluation matching the latest receipt's round number. It checks the archive scene fingerprint, mode, selected interviewers, round binding, and current directed relation/skill evidence before the result record is committed.
- UI can start the active round once its own strategy is locked and assessed; it continues to call the same scene service and existing async result evaluator.

## Protected boundaries

No second dispatcher or parallel mode implementation is introduced. Existing story/erotic entry modes, target selection, female-only affection branch, uploaded-media behavior, relationship pipeline, content prohibitions and TurnTransaction rollback remain the only execution path. No item/cash offer is executed, and scene completion is not hiring, membership, equity, salary settlement or faction authority.

## Verification

Adds `test:v463-player-interview-round-scene-dispatch` as a blocking workflow step and updates the V459 assertion for the dynamic round label. It checks continued-only round gating, per-round strategy/evaluation lookup, same dispatcher/transaction path, appended receipts, archive-based result binding and absence of a second mode pipeline.

## Status

`IMPLEMENTED / BLOCKING_CI_PENDING / PRE10_PARTIAL`; after the full suite validates rounds 2–7, V464 remains to calculate a range-bounded salary outcome from the round history and implement negotiation without bypassing existing C-layer approval or authoritative hire/contract flows.


CI historical assertion alignment: the shared panel template labels its button with `activeRoundNumber`; the V459 contract now checks that actual interpolated source expression while preserving its first-round coverage. No game behavior changed.


V463 static guard alignment: the panel narrows `roundProgress` in the `canStart` branch and then uses the non-optional property access `roundProgress.nextRoundNumber`. The test now matches that correctly narrowed access; scene eligibility is unchanged.


CI V463 assertion repair: the prompt check now searches for the literal TypeScript concatenation expression used in the source (`'第 ' + roundNumber + ' 轮正式场景`) instead of evaluating an undefined test variable. No service behavior changed.
