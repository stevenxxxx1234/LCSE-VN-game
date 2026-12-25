# PRE-V20.72.0 / PRE-10 — V458 existing-mode interview scene dispatch extension

## Starting checkpoint

Parent: `4efdddf1eec8cde77ee798fdfd50193127d3dfcf6082db9481887b538e8be8ed` (V457 relationship/profession compensation; GitHub Actions #789 passed all 81 workflow steps, including V456/V457 and existing NPC, dual-mode, technique, save, organization and territory regression).

## Implementation

- Adds a request-scoped `targetNames` override to the existing `GameActionRequestInput`. `selectTargetsForGameAction` routes that immutable list through the same existing `selectTargetsForMode` selector and does not write either persisted UI target store.
- Adds a neutral `faction-interview-panel` action source valid for both existing modes. It is not a third game mode and does not create a separate relationship or character model.
- Adds optional internal `turnTransactionId` and `onNarrativePrepared` integration hooks. The latter receives the created segment ID and text after narrative generation but before the parent scene TurnTransaction commits. A callback failure rolls back the same transaction; if a caller requires a narrative receipt but no narrative segment was produced, the action fails closed rather than committing an empty interview round.
- `dispatchGameAction` continues to call the same `processPlayerAction`, dual-mode text validator, relationship proposal validation, authoritative writes, scene archive and world-advance pipeline. It only forwards an optional pre-captured parent transaction and request-scoped targets.
- Adds `awaitPostCommitEroticStatusRefresh(segmentId)`. Existing erotic status-card generation remains fire-and-forget for ordinary UI actions. The interview flow can explicitly await the status projection associated with the committed scene before creating its asynchronous result panel. A bounded 64-scene promise receipt window avoids indefinite retention.

## Protected boundaries

No second scene-generation route is added. No global saved story/erotic target selection is changed. No mode text, adult target eligibility, global content policy, relationship rules, or existing story/NPC logic is changed. The new pre-commit callback is opt-in and absent from all existing callers. Ordinary erotic actions still do not wait for status-card generation unless an explicit caller awaits the scene receipt.

## Tests

- Extends `gameActionContract.test.mjs` to cover both story and erotic request-scoped targets, the interview source tag, and no mutation of the saved UI target arrays.
- Adds a blocking V458 source guard verifying the request override, same-transaction pre-commit callback ordering, no-narrative fail-closed behavior, and awaitable status-card projection.

## Status

`IMPLEMENTED / BLOCKING_CI_PENDING / PRE10_PARTIAL`; the next unit will implement persisted seven-round state and use this interface to begin a scene while atomically recording the created scene segment. Post-scene AI result-panel synthesis, relationship/offer resolution, pass/continue/fail decisions, salary adjustment, final authorized C-layer approval and protagonist-only exceptional application remain subsequent units.


CI #790 repair: the V458 source-guard assertion message now avoids an unescaped apostrophe in a single-quoted JavaScript string. No production implementation or gameplay behavior changed.
