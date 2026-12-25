# PRE-V20.72.0 / PRE-10 — V461 round continue/finish decision state machine

## Starting checkpoint

Parent: `ae87ee238020fb6f31843904bfd5b4bd20c5438430508440fb96cb6c2d2247fd` (V460 typed interviewer gender and post-scene result contract; GitHub Actions #798 passed all 84 workflow steps, including TypeScript, production build, V446–V460 PRE-10 tests and existing technique/NPC/dual-mode/save regressions).

## Source requirement traced

The V20.72.0–V20.80.0 expansion, PRE-10 pp. 45–47, specifies:
- A successful round may be confirmed as the end of the interview at the current relationship/profession values, or the player may continue through additional rounds to improve the eventual salary outcome.
- An unsuccessful round before the seventh must offer continuation to another strategy/scene round.
- The process may not exceed seven rounds. If the seventh round still does not meet the result gate, the interview ends as failed.
- Continuing is a player decision; reaching a round threshold is not itself final C-layer hiring approval.

## Implementation

- Adds a versioned, application-persisted `FactionAdmissionInterviewRoundDecisionV1` record with round number, `continue|finish-now`, request ID/fingerprint, pre-write source fingerprint and result evidence reference.
- Adds optional decision history and `nextRoundNumber` to the round-progress model. They are optional so V459/V460 saves remain readable.
- Adds protagonist-only `faction.admission.interview.round.decision` with stable request/event IDs, optimistic world-version guarding, source/revision/result revalidation, append-only decision history and post-write readback.
- A failed result may only continue while below round seven. It cannot be confirmed as a passing result.
- A passed result may either finish now or continue while below round seven. At round seven only finish is offered.
- Continuing moves progress to `continued` and records the exact next round number without generating its scene or advancing time. This is the explicit hand-off for V462's per-round strategy setup.
- Finishing a passed round moves the interview to `completed` and progress to `passed`. It does not approve or create the C-layer employment.
- If the seventh recorded round fails, the result-recording transaction atomically marks progress `failed` and the interview `completed`; no extra continue decision is possible.
- UI exposes only the action allowed by the deterministic result and current round; final result remains visible after the interview ends and distinguishes success from a seventh-round failure.

## Protected boundaries

The decision updates only the existing interview application record. It does not modify affinity, skill, inventory, wallet, equity, membership, employment, salary or faction authority. It does not bypass the existing story/erotic scene dispatcher. Existing C-layer reviewer and hire-service authority remains unchanged.

## Verification

Adds `test:v461-player-interview-round-decision` as a blocking CI step and synchronizes earlier command-registry contract tests. It verifies the migration-safe model, seventh-round terminal rule, pass-only early finish, below-seven continuation, source/version rechecks, result readback, UI decision gates and absence of hiring/offer-settlement side effects.

## Status

`IMPLEMENTED / BLOCKING_CI_PENDING / PRE10_PARTIAL`; V462 must make `continued` actionable by adding a separate strategy draft/evaluation for each next round, carrying forward current interviewer relationship and profession-fit values, then reusing the V458/V459 same-mode scene transaction for rounds 2–7. Final salary-range calculation/negotiation and authorized C-layer hire remain later units.


CI #799 compile wiring repair: explicitly imports the new `FactionAdmissionInterviewRoundDecisionV1` contract in the interview service. No decision transition, eligibility or UI behavior changed.


CI #799 JSX narrowing repair: the result panel now uses a local `roundProgress` snapshot in the outer presence/result guard and a narrowed `resultProgress` alias inside the renderer. The continuation summary uses the same optional snapshot. This changes only TypeScript control-flow safety; the decision model and gameplay gates are unchanged.


CI #801 historical contract synchronization: the V456 command-registry sequence assertion now includes the V461 `faction.admission.interview.round.decision` command. Production command ordering is unchanged; this only aligns the older static test with the append-only command registry.


CI #802 historical UI contract synchronization: after V461 terminal result rendering introduced a locally narrowed `resultProgress` alias, the V460 source assertion was updated to reference that alias. The visible round number and result content are unchanged.
