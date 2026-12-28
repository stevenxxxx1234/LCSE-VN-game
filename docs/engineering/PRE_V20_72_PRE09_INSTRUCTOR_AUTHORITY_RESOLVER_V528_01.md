# PRE-09/V528-01 — Authoritative Profession Course Instructor Authority Resolver

## Status

**Closed / CI_VERIFIED as a domain evidence-resolution unit.** PRE-09 overall remains open.

## Authority model

The resolver deliberately reuses the existing authoritative identities and evidence sources; it does not create a parallel school, teacher, instructor, membership or credential store.

A Character is eligible to teach a pinned Profession Course only when all required evidence resolves:

1. The instructor has a canonical stable CharacterId and is alive.
2. The Character-owned qualification credential ledger is present and valid.
3. At least one active credential matches the Course's exact `professionDefinitionId` and `professionDefinitionVersion`.
4. The credential's issuer snapshot is consistent with the current trusted Profession Qualification Issuer Registry.
5. The current issuer is accredited and resolves to exactly one existing Faction in WorldState.
6. That Faction has an effective explicit custom role assignment for the same Character, with a recognized teacher/instructor title. A manager position with a teacher-like display title is not sufficient.
7. Future appointments, expired credentials, suspended/unaccredited issuers, missing evidence and malformed/conflicting records are handled distinctly.

The result is tri-state/fail-closed:
- `ELIGIBLE`: complete current evidence and a matching teacher appointment;
- `UNKNOWN`: a required source such as the credential ledger or issuer registry is not materialized;
- `BLOCKED`: the required qualification or current appointment is absent/expired/suspended;
- `CONFLICT`: malformed ledgers, contradictory issuer snapshots or ambiguous/missing institution identity.

## Code and test

- `domain/professionCourseInstructorAuthority.ts`
- `tests/v528-profession-course-instructor-authority.test.mjs`
- Reuses V493 Character credential ledger, V520 issuer registry, existing Faction role assignments and WorldState Faction identity.

## Verification

- GitHub Actions Run **#1351** / run ID `52384351076`: **success**, 171/171 workflow steps, 0 failures.
- V528-01's dedicated resolver test passed in that run.

## Explicit limits

This resolver establishes current institutional teaching authority for a pinned Profession Course. It does not infer course-specific pedagogical skill levels that are not represented in the current Course/Profession schema, and it does not create Book/Tool possession or Facility access evidence. Those are separate PRE-09 evidence gaps; absent evidence remains UNKNOWN rather than being invented.
