# PRE-CORE/V541 — GameCommand type/runtime whitelist parity

## Root cause

`GameCommandType` declared 145 valid command names, but `GAME_COMMAND_TYPES`—the runtime whitelist used by `validateGameCommand`—contained only 101. The two declarations had drifted. This caused correctly typed authoritative mutations to be rejected at runtime as `Unknown commandType`; the PRE-10 applicant salary-acceptance command was one concrete failing path.

## Change

- Rebuilt `GAME_COMMAND_TYPES` in the exact declared union order so all 145 declared command types are accepted by runtime validation.
- Added V541 parity test to compare the TypeScript union and runtime whitelist, reject duplicates and explicitly guard the PRE-10 salary acceptance command.
- No new command handler, mutation owner, alternate store or direct write path is introduced. `executeAuthoritativeMutation` still owns command validation, transaction, event, world-version and readback behavior; each service retains its existing `mutate` callback and domain validation.

## Scope and impact

The parity closure covers character profession credential/course/career commands; faction admission approve/reject and interview salary acceptance; profession, qualification, course, book, tool, facility and job-profile library commands; and all other declared GameCommand types. It restores the runtime contract already expressed by the union and existing services; it does not loosen any domain rules or authorization checks.

## Verification

- V541 static parity test is wired into both the full PRE workflow and browser acceptance workflow.
- The V540 browser salary-acceptance flow is the production integration regression: it must now commit the source-bound salary receipt while leaving C-layer approval, membership, vacancy, contract, money and world time unchanged.

**Status at 2026-12-30:** IMPLEMENTED / ACTIVE_BRANCH_BROWSER_CI_VERIFIED (Chromium Run #28 `52772329180`) / FULL_PRE_CI_RUNNING (Run #1475; V541 full workflow step 159 pending).