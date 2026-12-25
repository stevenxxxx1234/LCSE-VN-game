# PRE-V20.72.0 CI repair — V450 interview command registration assertion

Date: 2026-12-25
Branch: `feature/pre-01-02-technique-progression`
Parent HEAD: `23bb17181e1dcfcb9ed6b74c18508db018977322178d56f760b132d83a9febb2`
CI run: #774 `51717189046`.

## Failure

Full TypeScript, build, V446, V447 and V448 passed. V450 failed only because its source-contract test expected the `GAME_COMMAND_TYPES` array to place `faction.admission.interview.prepare` directly before `faction.cohort.member.materialize`.

## Root cause

V451 had correctly added a second explicit registered command, `faction.admission.interview.select`, between those two entries. The test remained pinned to the pre-V451 list ordering. This was an assertion drift, not a missing command registration.

## Repair

Update the expected contiguous command-list sequence to include both PRE-10 prepare and select commands. The independent GameCommand union assertion and production command registrations are unchanged.

## Verification

The new HEAD retriggers the entire blocking workflow. V450, V451 and all earlier gates must pass before these combined units are marked verified.

## Status

`COMMAND_REGISTRATION_GUARD_ALIGNED / BLOCKING_CI_PENDING`.