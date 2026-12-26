# PRE-09/V493 — Character-owned Profession Qualification Credential Ledger

## Unit identity
- Unit: `PRE-09/V493`
- Parent: `cb0c63e7f4137b8776e732b28d77a3dff9f6e906b96d562378d4e2bc9605f386`
- Branch: `feature/pre-01-02-technique-progression`
- Depends on: V475 credential rules; V476–V478 versioned qualification definition catalog and persistence; V444 legacy cohort qualification projection.

## Gap closed
V475 defines a complete evidence-bound credential and revocation contract, but V476–V478 persist qualification definitions only. Character had only the older V444 `professionQualifications` cohort summary, not a versioned credential history.

## Delivered
- Adds optional `Character.professionQualificationCredentials` using the exact V475 credential type. It does not repurpose V444 `professionQualifications`.
- Adds a deterministic ledger validator bound to one stable Character ID, with immutable credential identity, V475 evidence-fingerprint validation, expiry/revocation status resolution, duplicate credential rejection and no duplicate currently active copy of the same qualification.
- Adds append and revoke pure operations. Append accepts only a valid active credential for the target Character and preserves existing history. Revocation delegates to the V475 idempotent, reason-bound rule.
- Hydrates and persists the optional ledger through the existing CharacterStore/ECS/IndexedDB persistence path; older saves with no field remain unchanged. A malformed ledger is rejected as a whole, never repaired into a valid certificate.
- Adds distinct issue/revoke command types for the future authorized issuer service and blocks generic Character upsert, protagonist initialization and ordinary Character updates from changing credential records.

## Authority boundary / not claimed
- This unit does not issue credentials, authenticate a school/faction/government/independent-board issuer, generate course completion receipts, or decide assessment/reviewer authority. The append primitive requires callers to complete V475 evidence and issuer authorization first.
- It does not convert V444 cohort summaries, course enrollment, Ability skill, profession contract or story text into credentials.
- It does not activate a Profession Definition or turn Job Profile into a credential issuer.
- Actual issuer/accreditation transactions, course attendance/assessment receipts, Character current career-grade runtime and hiring eligibility integration remain later PRE-09 units.

## Verification
Adds `test:v493-character-profession-credential-ledger` to the blocking workflow. Tests cover successful append, owner mismatch, duplicate ID/active qualification, evidence tamper rejection, idempotent revocation and mutation guards.


## V493-R1 boundary correction
Non-array serialized ledger values are now passed to the validator as-is, so `null`/scalar payloads take the rejection path rather than being normalized to an empty ledger. No valid historical credential is dropped or fabricated by this correction.
