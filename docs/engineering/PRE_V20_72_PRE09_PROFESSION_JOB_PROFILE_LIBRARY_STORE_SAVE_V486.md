# PRE-09/V486 — Profession Job Profile WorldStore and SaveBundle

## Unit identity

- Unit: `PRE-09/V486`
- Parent: `8519a8a53f250eac6e524411b6764c7cfe8ece108eef58acd825b57befcd86db`
- Branch: `feature/pre-01-02-technique-progression`

## Delivered

- Adds `professionJobProfileLibrary` to persisted WorldStore state.
- Adds authoritative create, bulk-create, update, duplicate and retire operations using V485 domain rules.
- Each operation uses `commitWorldCommand`, optimistically binds both Job Profile library and Profession Definition library revisions, re-reads revisions inside the transaction, validates immutable profile history against exact historical Profession Definition snapshots, and checks persisted readback.
- Adds five typed GameCommand variants.
- SaveBundle validates a present Job Profile library against the complete Profession Definition history. Legacy saves omitting the optional catalog remain valid; malformed present state is rejected.

## Preserved boundaries

This unit persists reusable Job Profile Definition records only. It does not create employer vacancies, appoint or hire Characters, mutate `types.Profession`, change salary/payroll/schedules or alter faction five-tier positions. Activation remains blocked pending a separate binding to the existing vacancy/hiring path.

## Verification

Adds `test:v486-profession-job-profile-library-world-store-save` for authoritative Store/Command wiring, revisions/readback, SaveBundle roundtrip, legacy omission and corruption rejection.


## V486 TypeScript import correction

`ProfessionJobProfileDefinitionV1` is declared by `professionJobProfileRules.ts`, not by the append-only library module. The WorldStore now imports that type from its defining module; runtime behavior and the serialized state contract are unchanged.
