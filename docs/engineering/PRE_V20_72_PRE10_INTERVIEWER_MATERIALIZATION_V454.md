# PRE-V20.72.0 / PRE-10 — V454 selected interviewer Character materialization

## Starting checkpoint

Parent: `968068bea612495acbcded7b4e6ccaf59910336588d635e8ca8bd803f0c1c958` (V453; complete CI run #776 passed).

## Requirement and architecture

V446–V450 generate and persist three full Character-shaped previews without CharacterIds. V451 stores the protagonist's explicit selection of one to three interviewers. V453 exposes the complete profiles and selection UI. Later interview scenes require stable Character identities and must reuse the existing Character, relationship and dual-mode authorities.

The existing turn transaction snapshots the full ECS Character registry through `ecsManager.toJSON()` and restores it through `ecsManager.fromJSON()` on rollback. The WorldStore application record is in the same transaction snapshot. V454 creates only selected Characters and writes their application CharacterId references within this cross-store boundary.

## Implementation

- Adds optional `materializedCharacterId` and `materializedAtWorldHours`; adds the `interviewers-materialized` lifecycle state without invalidating legacy applications.
- Registers `faction.admission.interview.materialize` as a dedicated GameCommand.
- Adds protagonist-only materialization requiring the pending C application, unchanged source fingerprint/revision/candidate snapshot, one-to-three selected IDs and unique normalized names.
- Creates only selected candidates through the existing `useCharacterStore._internal_addOrUpdateCharacter`; unselected drafts remain previews without CharacterIds.
- Neutralizes preview and final world profiles: no starting currency/assets, owned factions, inheritance, service history, profession qualifications, follow status, relations, employment, skills or equipment.
- Rechecks adult age, gender, identity uniqueness, global content policy and female-description policy at the write boundary.
- Resolves CharacterIds from CharacterStore readback, attaches IDs only to selected candidate records and verifies both application and Character readback before accepting the transaction.
- Partial creation/readback failure uses the existing ECS+WorldStore rollback snapshot. Idempotent retry returns existing identities only when all selected IDs still resolve correctly.
- Adds a separate player confirmation after selection and locks the selection after materialization.

## Protected gameplay boundaries

No relationship edges, B-layer membership, C-layer employment, salary, assets, equipment, currency, inventory transfers, ownership shares, governance authority or permissions are created. NPC self-job search, employer review, ordinary direct hiring and existing story/erotic dispatch remain untouched. Scene orchestration and female-target routing are later PRE-10 units.

## Verification

Adds `test:v454-player-interviewer-materialization` and a blocking CI step for command registration, selected-only creation, ECS rollback coverage, identity/content validation, readback, explicit confirmation and absence of hiring/membership/relationship/transfer effects.

## Status

`IMPLEMENTED / BLOCKING_CI_PENDING / PRE10_PARTIAL`; strategy setup, evidence-backed evaluation, scene dispatch, asynchronous results, seven-round progression, salary negotiation, final hire and protagonist-only break-in remain later units.