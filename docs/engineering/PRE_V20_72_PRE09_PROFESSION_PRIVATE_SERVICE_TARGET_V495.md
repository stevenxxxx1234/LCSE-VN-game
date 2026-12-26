# PRE-09/V495 — Pinned Profession Contract and Exactly-One Private-Service Client

## Unit identity
- Unit: `PRE-09/V495`
- Parent: `cc4759114c14635992ccb01a2b219ae4e6147f268247da510b060a430f18716f`
- Depends on: V491b exact Job Profile vacancy activation; V492 candidate eligibility; V493 Character credential ledger; V494 qualification gate; V473 private-service policy.

## Gap closed
The C-layer employment contract retained only a Job Opening ID. It did not freeze which exact Job Profile and Profession Definition versions were approved at hire, so downstream career/private-service policy evaluation could be redirected by later catalog edits or vacancy changes.

## Delivered
- A bound Job Profile hire stores exact Job Profile ID/version and Profession Definition ID/version on the employment contract.
- Idempotent re-hire replay requires the same four references; it does not silently upgrade an old contract.
- CharacterStore prevents changing or deleting the pinned references after hire. New pins enter only through the authoritative `profession.hire` write. Existing contract pins/targets cannot be rewritten through import updates.
- For a bound contract whose pinned Profession Definition declares `privateServicePolicy.enabled` and `targetCardinality: exactly-one-character`, the first successfully delivered bilateral service binds the exact client Character ID.
- Further services from that Profession contract can only target that Character. The rule inspects persisted provider receipts, rejects conflicting historic clients and returns UNKNOWN if the bounded 500-row history has truncated an unbound history.
- The first target is persisted with the paid service receipt and read back. It cannot be set at hire, cleared or changed by ordinary Character updates.
- Relationship-threshold policy remains a future resignation-review trigger only; this unit does not auto-terminate the contract or modify relationships, membership, organization tier or salary.

## Protected behavior
- Legacy contracts without pinned Job Profile references retain the former service-delivery path.
- Later catalog edits do not alter a contract's pinned profession policy owner.
- C-layer employment remains separate from B-layer membership and other organization layers.
- Service payment remains the existing bilateral Character transfer; it is not converted into work hours or organization attendance.
- No career grade, credential or service-hour evidence is fabricated.

## Verification
Adds `test:v495-profession-private-service-target` to the blocking workflow. Coverage includes first-client binding, same-client reuse, second-client rejection, historical conflict, malformed evidence, truncation UNKNOWN, legacy pass-through and write guards.


## V495-R1 TypeScript module-augmentation repair
The initial full typecheck correctly identified that the new model-extension file had no top-level import/export, so its relative `declare module '../types'` was parsed as an illegal ambient declaration. The file now imports `../types`, making it an external module augmentation in the same shape as the repository's established versioned model extensions. The `Profession` fields and runtime behavior are unchanged.


## V495-R2 C-layer command identity correction
The CharacterStore contract pin guard intentionally accepts new version-bound contracts only from the C-layer hire command. The existing `_internal_updateCharacter` call already supplied the dedicated `profession:hire-contract` origin but omitted its `commandType` metadata, so the new guard would otherwise reject a correctly authorized hire. The authoritative hire write now explicitly carries `commandType: 'profession.hire'`; the test asserts the exact paired origin/command identity.
