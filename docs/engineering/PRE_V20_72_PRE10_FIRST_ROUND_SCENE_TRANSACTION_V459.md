# PRE-V20.72.0 / PRE-10 — V459 first-round scene transaction

## Starting checkpoint

Parent: `c0f537de5eecbedafa01c09680b40a1c94c889a86da5c6c544ea2afc8a4f3f01` (V458 dispatcher extension plus syntax-only test repair; V457's parent Actions #789 passed all 81 checks. V458 itself is covered by the current #791 full CI run.)

## Implementation

- Adds an optional, versioned `roundProgress` object to the existing player-interview application record. Legacy applications remain valid with the field absent.
- Records a maximum of seven rounds, the current round, round status, idempotent request ID/fingerprint, exact interviewer and mode-target CharacterIds, scene segment ID, scene text fingerprint, strategy/evaluation/source fingerprints, source world version and in-game timestamps.
- Requires the protagonist applicant, a live C-layer pending application, materialized selected interviewers, a locked strategy and a current PRE-10 pre-scene assessment whose semantic evidence fingerprint still matches the live directed relationship, exact profession skill, item ownership and wallet snapshot.
- If the strategy is story mode, the round targets exactly the selected interviewers through the story target list. If the separately locked affection branch selects erotic mode, it targets only the locked selected female interviewers. No existing persisted story/erotic UI target lists are changed.
- Builds the round prompt from the existing job, interviewer profile, strategy and assessment context. It explicitly requests only one interview scene, not a final pass/fail, hire, salary contract, transfer, membership or permission.
- Calls the existing `dispatchGameAction` with the existing mode, neutral `faction-interview-panel` source, request-scoped target override and the parent TurnTransaction introduced by V458. All ordinary dual-mode, global-content, narrative, relationship-proposal, scene archive, post-commit relationship and world-time rules remain in force.
- The scene receipt is persisted in the same parent TurnTransaction via `faction.admission.interview.scene.commit`, invoked from the pre-commit narrative callback. The receipt verifies the actual segment was created in the current story history and that the application still references the same locked strategy/evaluation and selected Characters.
- If dispatch or receipt persistence fails, the parent scene transaction rolls back. A repeated identical request returns the durable receipt instead of generating a second scene; a new request cannot start a duplicate first round while the round is awaiting its asynchronous result.
- In erotic mode, explicitly awaits the existing post-commit erotic status-card projection for this scene before returning, so the next unit can create the asynchronous interviewer result panel only after the same mode pipeline has completed.
- Adds player UI to start the first round only after pre-scene assessment and shows the durable scene receipt/status while the async result panel is pending. Interviewer selection becomes immutable once Character materialization starts; strategy editing/reevaluation is no longer exposed after materialization.

## Protected boundaries

This unit does not calculate the post-scene pass/fail outcome, grant a job, change the authorized C-layer reviewer, negotiate salary, transfer items or money, create equity, or create B membership. It does not treat AI narrative content as an employment fact. The final hire must still be approved through the existing authorized C-layer dimension service and existing authoritative hire service; interviewer status is not approval authority.

## Verification

Adds `test:v459-player-interview-round-scene-transaction` as a blocking CI step. It verifies the optional versioned seven-round model, current assessment gate, same-transaction receipt callback, existing-mode dispatcher use, target freeze, rollback boundary and lack of direct hiring. Existing V458 and V450 command-registration guards are extended to protect the new receipt command.

## Status

`IMPLEMENTED / BLOCKING_CI_PENDING / PRE10_PARTIAL`; asynchronous post-scene interviewer result panel, current directed relationship/profession evaluation, pass/continue/stop state machine, maximum-seven terminal decision, offer settlement, salary adjustment and player-only exceptional application remain subsequent PRE-10 units.


Pre-CI review repair: the round runner imports its versioned progress/receipt contracts explicitly, and same-request replay now verifies that the stored C-application belongs to the invoking protagonist before returning its existing receipt.


CI #793 TypeScript repair: the shared strategy-assessment snapshot now explicitly returns the already-resolved applicant and selected live interviewer Characters for round prompt construction. The scene callback's committed application is read through an explicit post-dispatch typed snapshot because assignment is made inside an async callback and is not visible to TypeScript control-flow analysis. Runtime/transaction logic is unchanged.


CI #794 type repair: the initial round-progress record starts at revision 1. The service rejects any existing roundProgress before constructing this first record, so there is no prior progress revision to increment.


## CI #795 historical UI guard synchronization

The V454 materialization regression previously asserted only that the choice UI was hidden after the materialized state. V459 deliberately tightens that lifecycle: choices are editable only in `candidate-drafts-ready` and `interviewers-selected`; after materialization they stay immutable throughout the scene/result rounds. The legacy V454 source assertion now checks this stronger allowlist instead of requiring the superseded single-state negative check. No production UI behavior was weakened.
