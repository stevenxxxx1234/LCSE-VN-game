# PRE-V20.72.0 / PRE-10 — V448 Full interviewer Character profile previews

## Requirement mapping

PRE-10 requires three generated interviewers with full inspectable Character panels before the player selects one, two or three. V446/V447 produce and validate the three bounded interviewer seeds. V448 expands each seed into a complete Character-shaped preview using the existing Genesis and CharacterStore sanitization rules.

## Implementation

- Adds `services/playerJobInterviewCandidateService.ts`.
- Revalidates the three candidate IDs against the exact application and opening IDs and refreshes the live Character name snapshot.
- Uses the existing `genesisEngine.forgeCharacter` path for name/gender-specific profile generation and `sanitizeAndCalculateStats` for deterministic derived stats.
- Applies the already validated 18–150 age to both age and age-in-days, then verifies the final sanitized Character still matches the seed age.
- Rechecks name uniqueness against the complete live Character list and after all three AI calls to prevent a concurrent duplicate.
- Runs the global generated-content policy for the entire Character snapshot and the stronger female-description policy for female candidates.
- Removes CharacterId/entity version and clears relationships, professions, skills and equipment; the candidate is explicitly not followed.
- Returns full Character panel data as ephemeral drafts only. It does not persist candidates, create CharacterIds, update relationship edges, grant faction membership, create Profession contracts or move items/money.

## Compatibility and safety boundaries

The service reuses the existing Character profile and derived-stat rules; it does not create a second character-generation algorithm. It deliberately does not call `createCharacterFromTempForm`, whose normal workflow follows an NPC and persists it through Character lifecycle side effects. Selected-candidate creation is a later, separate authoritative operation with its own transaction, rollback, CharacterId and readback requirements.

## Verification

Adds `test:v448-player-job-interviewer-character-drafts` as a no-write/source-contract guard. The blocking full-project typecheck compiles the service against the existing Genesis, CharacterStore and policy APIs.

## Status

`IMPLEMENTED / BLOCKING_CI_PENDING / PRE10_PARTIAL`. This closes the full-panel preview slice only.
