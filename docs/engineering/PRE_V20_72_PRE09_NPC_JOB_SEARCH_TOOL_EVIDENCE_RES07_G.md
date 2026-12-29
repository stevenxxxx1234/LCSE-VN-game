# PRE-09/RES-07-G — NPC Job Search and Application Physical Tool Evidence Handoff

## Unit identity and deduplication

- Unit: `PRE-09/RES-07-G`.
- Parent chain: extends RES-07-A through RES-07-F and reuses the V492 Job Profile candidate evaluator.
- This is not a second Tool catalog, item-binding ledger, inventory authority, Job Profile evaluator, or NPC application model.
- Existing RES-07-A/B/C/D/E/F remain closed as separately scoped units. This unit closes only the NPC caller handoff gap identified by RES-07-F.

## Defect boundary

RES-07-F made the shared Job Profile candidate evaluator capable of checking exact physical Tool ownership, but NPC job discovery and application callers did not provide that evidence. A Job Profile requiring a portable physical Tool therefore remained UNKNOWN for NPCs even when the NPC already owned the exact bound item. More importantly, the application preflight used a weaker direct evaluator call, separate from the search caller, creating a risk of search/application evidence drift.

## Implementation

- `domain/npcJobSearchRules.ts` accepts the same optional Tool catalog, append-only binding ledger, candidate-owned item snapshot and global item snapshot used by the existing V492 evaluator.
- `services/npcJobSearchService.ts` now builds those snapshots from the authoritative player inventory, per-Character inventories, system inventory and every Character's equipment. The candidate-owned snapshot is selected by stable CharacterId; global item identity collisions remain visible to the shared resolver.
- NPC search passes exact current Profession Tool catalog and RES-07 binding ledger to the same `inspectProfessionJobProfileCandidateEligibilityV1` used by player hiring.
- `services/npcJobApplicationService.ts` no longer calls the evaluator directly with an incomplete input set. During the authoritative mutation preflight it re-runs the inventory-aware search against current stores and requires the exact faction/opening/skill tuple to remain eligible before writing the application.
- Existing semantics are unchanged: submitting an application does not reserve a vacancy, charge a fee, add membership or create employment.

## Evidence contract

| Evidence state | NPC search/application result |
|---|---|
| Required Tool has no exact active definition/binding/item evidence | UNKNOWN / fail closed |
| Bound physical item exists but belongs to another Character | Not eligible |
| Applicant owns exact fingerprint-matching bound portable Tool | Eligible, subject to all other existing candidate gates |
| Fingerprint, item identity or global ownership snapshot conflicts | UNKNOWN / fail closed |
| Non-portable workstation/software Tool kind | UNKNOWN pending Facility/license evidence |

## Verification

- Existing test: `tests/v492-profession-job-profile-candidate-eligibility.test.mjs`, extended with NPC discovery cases for missing evidence, another Character's ownership and applicant-owned exact physical Tool.
- Existing npm test command: `test:v492-profession-job-profile-candidate-eligibility`, extended to compile the existing NPC search domain rule. No duplicate test runner or workflow was created.
- Targeted V492 runtime step: Run #1405 / `52428158837`, step 116 — **PASS** (including missing evidence, other-owner Tool and applicant-owned exact Tool cases).
- Full Run #1405 stopped at V494 because its pre-existing source assertion still expected the removed weaker `nowWorldHours: now` direct-evaluator call in the application service. V494's assertion was updated to require the shared inventory-aware `discoverNpcJobOpenings(input.characterId)` revalidation instead. This was a stale test contract, not a production runtime failure.
- Full verification: Run #1416 / `52452976415`, exact source HEAD `acbb291ed5996c24fe97698ced60d470bb7727cf87c1e72ff59da40454ebccbc`, step 116 PASS; full workflow **176/176 successful, 0 failures, 0 skipped**.

## Explicit remaining boundaries

- NPC autonomous Tool acquisition, transfer, binding and unbinding are not implemented by RES-07-G.
- Non-portable workstation/software Tool kinds still require Facility/license evidence.
- Facility blueprints remain definitions, not physical world instances. PRE-09 facility access remains UNKNOWN until the V20.74 Spatial Graph/physical Facility instance model supplies Character-bound ownership/availability/access evidence. No blueprint is promoted to a fictional building or access right.
- Browser/IndexedDB manual E2E and the broader PRE-09/PRE-11 acceptance remain open.

**Status: CLOSED / CI_VERIFIED for PRE-09/RES-07-G only. PRE-09 remains OPEN.**
