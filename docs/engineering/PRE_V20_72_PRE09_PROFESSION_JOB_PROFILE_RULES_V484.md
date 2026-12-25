# PRE-09/V484 — Profession Job Profile Definition Rules

## Unit identity

- Unit: `PRE-09/V484`
- Parent: `b0c5e0f8ba7e65f57aa3988b6dff336889b05568f1f23539dc2d5636cf4bb776`
- Branch: `feature/pre-01-02-technique-progression`

## Requirement trace

PRE-09 requires the Profession Definition to list its Job Profile IDs and requires a complete profession to connect career grade, skill requirements, qualifications, learning materials, courses, facilities and hiring positions. The repository already contains `ProfessionDefinitionV1.jobProfileIds`; it did not yet contain a canonical reusable Job Profile definition. Existing `FactionJobOpening` is an employer-specific vacancy, while `types.Profession` is a live employment contract. Neither is suitable as a reusable profession-level role standard.

## Delivered

- Defines a typed Job Profile template pinned to the exact Profession Definition ID/version and career track.
- Keeps career grade (life 1–5; cultivation 1–12) distinct from skill rank; skill requirements point to nodes in the owning Profession Definition's skill tree and can require a higher skill tier.
- Qualification/course/book/tool/facility references must already be declared by the owning Profession Definition.
- Name, description, responsibilities and tags reuse the existing profession global content/text validator.
- AI proposal checks prevent changes to locked profession bindings, career grade, skills and resource requirements.
- Profile activation is blocked until a later unit explicitly binds the profile to the existing faction vacancy and hiring flow.

## Preserved boundaries

This is a reusable job-standard definition only. It is not a FactionJobOpening, does not create a vacancy, does not appoint or hire a Character, and does not create or mutate `types.Profession` employment contracts, salary, payroll, schedules or faction five-tier position evidence. Existing faction position/membership and `professionalService` hire pathways remain authoritative.

No new gender policy is introduced: the owning Profession Definition continues to govern female-only and all other entry constraints. The global content prohibition remains unchanged.

## Verification

Adds `test:v484-profession-job-profile-rules` for exact profession snapshot binding, career/skill separation, registered resource references, global content rejection, AI field locks and the activation gate.


## V484 test fixture snapshot selection correction

The Profession Definition library also includes untouched canonical seeds in its current catalog. The Job Profile test now selects the exact custom Profession Definition by ID rather than assuming the first sorted catalog row belongs to the fixture. Production exact-snapshot validation is unchanged.
