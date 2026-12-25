# PRE-V20.72.0 / PRE-10 — V455 interview strategy branches and locking

## Starting checkpoint

Parent: `3a5b801f0916f3945498cfebddbe4c9710c6ff3e628fdd30fe42e05f2cc6cd25` (V454 plus the V450/V451 static-test repairs; full Actions run #779 completed successfully).

## Source requirement traced

The V20.72.0–V20.80.0 stage expansion, PRE-10 (pp. 41–47), requires: one overall strategy; optional item-investment branch when one or more owned items are selected; optional money branch when an amount is entered; a separately lockable affection-interaction branch when one or more selected interviewers are women; each applicable branch can be locked separately; and the overall strategy is confirmed only after the player's choices. It distinguishes research contributions to the organization from gifts to interviewers, and describes cash as a bribe, capital injection or equity-related proposal.

## Implementation

- Adds a versioned, optional PRE-10 strategy contract under the existing application-scoped `playerInterview`; legacy A/B/C applications and V446–V454 interview snapshots remain readable.
- Keeps interviewer choice immutable after V454 materialization and ties strategy data to the selected stable CharacterIds.
- Adds the independent `faction.admission.interview.strategy.configure` GameCommand and protagonist-only authoritative service.
- The item branch only accepts unique item IDs currently in the protagonist's bag. It verifies the global single-owner invariant across protagonist inventory, NPC inventories, equipment and the system inventory pool, snapshots the selected item identity/value and records whether the intent targets the organization or one of the selected interviewers.
- The cash branch accepts a nonnegative safe-integer amount, records one of bribe/capital-injection/equity-investment purposes, and rejects amounts above the protagonist's current wallet balance at both preflight and write boundary.
- The affection branch is exposed only when at least one selected, materialized interviewer is a living adult woman. It binds the branch to those selected CharacterIds. Locking that branch alone switches the recorded round mode to the existing erotic mode; otherwise the strategy remains on the story mode path.
- The overall strategy is confirmed in a second explicit UI step. Each applicable branch has its own lock state; editing branch text clears that branch's local lock.
- All user-entered strategy text passes the existing world-content policy. The strategy has an application revision, request fingerprint, selected-interviewer snapshot and idempotent request ID.

## Protected boundaries

V455 records intent only. It does not transfer item ownership, grant affinity, transfer currency, create equity/shareholding, hire or admit anyone, create employment contracts, or advance the story. The existing quick-gift service requires a prior mutual relationship and is intentionally not bypassed for strangers selected as interviewers. The stored `executionStatus: not-executed` makes this explicit. A later PRE-10 settlement unit must implement a separate interview-specific, authorized, readback-checked transaction for any actual item/money contribution.

No story/erotic interaction dispatcher is changed in V455. The mode flag is only a locked strategy decision; actual scene dispatch must go through the existing dual-mode dispatcher and its content guards.

## Verification

Adds `test:v455-player-interview-strategy-locking` as a blocking workflow step. It checks schema migration compatibility, command registration, selected-item ownership validation, cash balance guards, adult-female target gating, branch locks and explicit confirmation, and absence of early item/currency/relationship mutations. The full TypeScript, production build and existing NPC/dual-mode/technique/save regression suite remain blocking.

## Status

`IMPLEMENTED / BLOCKING_CI_PENDING / PRE10_PARTIAL`; strategy evaluation, settlement of real offers, mode-specific scene dispatch, async interview result panel, seven-round progression, success/failure closure, contract salary negotiation, final C-layer hiring and player-only exceptional application remain subsequent PRE-10 engineering units.
