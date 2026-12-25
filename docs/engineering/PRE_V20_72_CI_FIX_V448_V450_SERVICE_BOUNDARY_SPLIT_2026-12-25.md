# PRE-V20.72.0 CI repair — separate V448 read-only preview from V450 persistence

Date: 2026-12-25
Branch: `feature/pre-01-02-technique-progression`
Parent HEAD: `ba227b48cb472aaa5d16a24b9393da69cf3351c6871335d7e0f9c7d879213166`
CI run: #765 `51711460546`.

## Failure

V441, V443–V447 and the V444 materialization regression passed. V448 failed because its read-only service source test found `executeAuthoritativeMutation` in `services/playerJobInterviewCandidateService.ts`.

## Root cause

V450 had appended its authoritative application persistence operation to the V448 preview service module. The V448 negative source guard correctly rejected that: the candidate preview builder must not be able to mutate world state. This was a module-boundary regression, not a flaw in the Character preview behavior.

## Repair

- Restore `services/playerJobInterviewCandidateService.ts` to a strictly read-only module containing only `preparePlayerJobInterviewerCharacterDrafts`.
- Move the PRE-10 application-state generation/persistence operation to `services/factionAdmissionInterviewService.ts`; it imports and calls the read-only preview builder.
- Update V450 source-contract tests to check authoritative command/transaction/readback only in the persistence service, while checking the preview module has no write APIs.
- Add the new service/report paths to the blocking workflow's path filter.

No gameplay logic, identity, content policy, A/B/C admission conditions, Character profile fields, transaction semantics or selection rules are loosened.

## Verification

Full workflow must rerun on the new exact HEAD. V448 must pass with the preview module read-only; V450 must then pass with writes isolated to the authorized application persistence service.

## Status

`V448_V450_MODULE_BOUNDARY_RESTORED / CI_PENDING`; no PRE-10 or pre-stage acceptance is implied.