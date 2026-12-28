# PRE-09/RES-07-F — Physical Tool evidence at Job Profile candidate eligibility

## Unit boundary
RES-07-F connects the existing RES-07 physical Tool ledger to the existing Job Profile candidate gate used by hiring. It does not add a new Job Profile, Profession, Tool or inventory model.

## Delivered
- A Job Profile with requiredToolIds no longer remains unconditionally UNKNOWN when authoritative evidence exists.
- Candidate eligibility resolves exact active Tool Definition pins against the existing physical item binding ledger and the candidate's current inventory/equipment ownership snapshot.
- Missing binding/item evidence remains UNKNOWN.
- A bound physical Tool owned by another Character is BLOCKED as not owned by the applicant.
- A candidate-owned, fingerprint-matching physical Tool can satisfy the corresponding requiredToolIds.
- Fingerprint/provenance conflicts remain fail-closed as UNKNOWN; no caller-supplied Tool claim is trusted.
- The authoritative hire service supplies the candidate's current player/NPC inventory, system pool and equipment snapshot to the same evaluator used inside its commit-time revalidation.
- Job Profile Facility requirements remain UNKNOWN; no blueprint is promoted into a physical Facility instance or access right.

## Verification
- Extended tests/v492-profession-job-profile-candidate-eligibility.test.mjs for missing Tool evidence, another Character's ownership, applicant ownership and fingerprint conflict.
- Existing V492 CI step already runs this test; no duplicate test runner was added.

## Remaining work
NPC job-search/application still fail closed when Tool evidence is not materialized by their caller; NPC acquisition and autonomous Tool binding remain open. Facility access awaits the physical Spatial Graph/Facility instance model. PRE-09 remains open.
