# PRE-V20.72.0 / PRE-10 — V450 persistent interviewer draft preparation

## Requirement mapping

PRE-10 requires the three generated interviewers and their complete Character panels to remain inspectable before the applicant selects one, two or three. V446–V448 provide validated candidate seeds and full read-only Character previews; V450 persists those previews on the existing player A/B/C admission application so the interview panel can survive rerender, navigation and reload.

## Implementation

- Extends the current admission application record with an optional, versioned `playerInterview` state. Legacy A/B/C applications without the field remain valid.
- Adds a separate `services/factionAdmissionInterviewService.ts` application service, keeping the V448 `playerJobInterviewCandidateService.ts` as a read-only preview builder.
- Adds `preparePlayerJobInterviewForAdmission`: it is player-only, requires the application's C dimension to remain pending, re-builds the current A/B/C admission plan and revalidates the selected job/skill set before generating candidates.
- Uses the existing `useSettingsStore.aiConfig` value passed by the caller via `aiConfig`, V447's bounded provider adapter and V448's full Character preview builder.
- Binds candidate identity to the exact application and the sorted set of selected job openings. Multi-opening applications receive one joint interviewer panel with all selected job descriptions in the prompt context.
- Captures a source fingerprint over the application selection, job options/openings, faction description/type, applicant identity/version and the complete current Character-name snapshot. Before commit, the service re-reads authoritative state and rejects stale source evidence or an already-prepared competing panel.
- Persists exactly three full Character-shaped previews, each without CharacterId/entityVersion and with empty relationships, professions, skills and equipment. A later step must explicitly select and materialize candidate(s).
- Wraps the Faction application update in `executeAuthoritativeMutation` using the explicitly registered `faction.admission.interview.prepare` command type, writes through the existing world store, and verifies the persisted preview set by readback.
- Deep-clones the optional PRE-10 state whenever the admission service returns an application record.

## Authority and compatibility boundaries

V448's full Character preview builder remains a separate, read-only `services/playerJobInterviewCandidateService.ts` module. The V450 application service imports that builder and only persists its returned preview snapshots.\n\nV450 creates no interviewer Character entities and no relationships, membership, Profession contracts, salary, items, cash or permissions. It only persists the already content-checked preview snapshots inside the applicant's existing C-layer admission application. It does not change NPC self-job application/review, existing direct-hire paths, A/B/C approval semantics, story/erotic mode dispatch or save-bundle keys.

## Verification

Adds `test:v450-player-interviewer-draft-persistence` for application model presence, the declared and runtime-registered GameCommand, AI/preview wiring, optimistic source revalidation, authoritative transaction/readback and the separation between the read-only Character preview service and the persistence operation. The PRE-10 V450–V466 source guards now share `tests/game-command-registration-assertions.mjs`, which checks command membership in both `GameCommandType` and `GAME_COMMAND_TYPES` without depending on comma-separated source formatting. Full TypeScript/build validation compiles the production service.

## Status

`IMPLEMENTED / CI_VERIFIED (Run #1475 steps 77–93 passed) / PRE10_PARTIAL`; no applicant selection or real Character creation is performed in this unit. The shared V450–V466 command registration guard correction is included in commit `f31ce9d...`.