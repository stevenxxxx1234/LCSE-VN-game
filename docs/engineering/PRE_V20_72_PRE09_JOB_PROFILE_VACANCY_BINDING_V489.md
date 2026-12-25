# PRE-09/V489 — Job Profile to Faction Vacancy Binding Contract

## Unit identity

- Unit: `PRE-09/V489`
- Branch: `feature/pre-01-02-technique-progression`
- Parent: `397d2e0cc43b1095638e8cb4cad8c0b6ad19a1883fbb2620478966bb2fe7d50e`

## Delivered

- Adds optional `professionJobProfileId` and `professionJobProfileVersion` to the existing `FactionJobOpening` extension. The pair is all-or-nothing; malformed or partial pairs fail the existing vacancy structural validator. Both absent preserves legacy behavior.
- Adds a pure resolver against append-only Job Profile history and the exact owning Profession Definition snapshot.
- Binding states: `UNBOUND` (legacy vacancy), `RESOLVED` (exact profile version and owner snapshot validate), `UNKNOWN` (catalog or exact version not materialized), and `CONFLICT` (partial/malformed pair, invalid profile history, retired version or profession registration mismatch).
- Gate states are deliberately separate: `NOT_REQUIRED`, `SATISFIED`, `BLOCKED`, `UNKNOWN`. A draft/proposed profile may be structurally RESOLVED but remains BLOCKED; only an exact active profile version satisfies the Job Profile gate.
- The resolver does not claim whole-candidate eligibility, career-grade evidence, credential completeness, skill matching, employer funds, vacancy capacity or faction position requirements.

## Preserved boundaries

No hiring behavior is changed in this unit. Legacy openings without the optional pair remain valid and follow existing eligibility and hire pathways. This unit does not publish vacancies, activate profiles, submit NPC applications, hire Characters, mutate membership or write employment contracts. Later integration will use the existing `professionalService.hireCharacterToFaction` authoritative pathway, rather than bypass it.

## Verification

Adds `test:v489-profession-job-profile-vacancy-binding` for legacy UNBOUND, exact-profile resolution, draft-blocked and active-satisfied gates, missing target UNKNOWN, malformed/partial pairs and retired-profile conflicts.
