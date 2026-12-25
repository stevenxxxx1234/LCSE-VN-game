# PRE-V20.72.0 / PRE-10 — V453 player interviewer review and selection UI

## Requirement mapping

PRE-10 requires three complete interviewer Character panels and explicit player selection of one, two or three interviewers. V446–V450 validate and persist candidate previews; V451 provides an authoritative selection transaction. V453 connects those units to the faction application screen.

## Implementation

- Adds `FactionAdmissionInterviewPanel`, mounted only for a protagonist's still-pending C-layer application.
- The parent subscribes to the live world store so candidate-generation and selection readbacks immediately update the application UI.
- Uses the existing configured AI provider through `useSettingsStore.aiConfig` and the existing candidate preparation service.
- Presents three candidate summaries and an expandable read-only full Character snapshot. Every own Character field is enumerated except `characterId` and `entityVersion`; portrait URLs render only for HTTP(S).
- Allows one to three selections, prevents a fourth selection, and saves the chosen IDs through the existing authoritative selection service.
- The component is protagonist-only and explains that candidates remain preview records rather than world Characters, relationships, employees or permission holders.

## Compatibility and protected boundaries

No Character store writes, CharacterIds, relationship changes, B-layer membership, Profession contracts, salary, cash, item transfers, authority or permissions. Existing NPC job search/employer review, direct hire, A/B/C semantics and story/erotic mode dispatch remain untouched.

## Verification

Adds `test:v453-player-interviewer-panel` for live-store mounting, protagonist-only gating, configured AI wiring, full Character snapshot rendering, 1–3 selection and absence of direct Character/hire/relationship mutations. Full typecheck/build and protected regression gates remain in the blocking workflow.

## Status

`IMPLEMENTED / BLOCKING_CI_PENDING / PRE10_PARTIAL`; strategy branches, offers, scene dispatch, asynchronous evaluation, seven-round lifecycle, salary negotiation, final hire and protagonist-only break-in application remain incomplete.