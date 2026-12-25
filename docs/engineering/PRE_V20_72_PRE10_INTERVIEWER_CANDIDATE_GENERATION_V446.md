# PRE-V20.72.0 / PRE-10 — V446 interviewer candidate draft contract

## Requirement mapping

PRE-10 specifies that the player first describes the desired interview panel, then the system creates three distinct interviewer candidates with inspectable profiles and lets the player select one, two or three. This unit establishes the bounded candidate-data contract and selection rules before any world writes are permitted.

## Implementation

- Adds a versioned ruleset fixing the candidate count at three, selected panel size at one to three, and the future interview-round cap at seven.
- Validates organization, opening and applicant-preference context through a strict allow-list and bounded lengths.
- Validates exactly three candidates with ordered unique indices, unique names, no collision with existing Character names, and only male/female human gender values.
- Candidate drafts contain only a name, gender, interview perspective, department perspective and bounded descriptive seed/rationale. No CharacterId, skill score, relationship score, employment, membership, salary, item, cash or authority is generated.
- Adds a selection validator requiring one to three unique candidate IDs from the exact generated set.
- Every context and candidate text string passes the global content policy. Unknown fields, malformed output, prohibited text, duplicate identities and prompt-supplied extra authority fail closed.

## Authority boundary

V446 is a pure candidate-schema/rule unit. It does not create or mutate Characters, relationships, Faction membership, C-layer Profession contracts, money, inventory or narrative state. A later selected-candidate materialization operation must use the existing Character lifecycle, authoritative mutation, rollback and readback contracts; no interviewer candidate becomes a world fact merely because an AI drafted it.

## Verification

Adds `test:v446-player-job-interviewer-generation` with strict TypeScript compilation of the pure rules and focused positive/negative cases.

## Status

`IMPLEMENTED / BLOCKING_CI_PENDING / PRE10_PARTIAL`. This is not the full PRE-10 interview implementation.
