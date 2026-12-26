# PRE-09/V491b — Vacancy-scoped Job Profile activation runtime

## Unit identity
- Unit: `PRE-09/V491b`
- Parent: `PRE-09/V491` domain-only append-only activation contract.
- Scope: connect the V491 domain transition to the authoritative WorldStore, faction vacancy record and organization editor.
- This is a bounded PRE-09 unit, not PRE-09 or preparatory-stage acceptance.

## Delivered
- Adds the authoritative command `world.profession-job-profile-library.activate` and a WorldStore activation action that uses the existing optimistic-revision/transaction/readback helper.
- Adds a faction service operation that resolves one unique live Faction and one unique saved `FactionJobOpening`, checks its exact profile ID/version, requires an active vacancy with remaining capacity, and rejects stale opening snapshots.
- Runs the profile-history append and the vacancy's exact version-pin update under the existing organization transaction boundary. The only permitted vacancy-field change is the version pin from the exact draft/proposed version to the newly activated version.
- Reads both stores back and verifies the exact active profile version, the vacancy binding status, and all non-version vacancy fields.
- Exposes a guarded browser action only for a persisted exact vacancy. Local unsaved editor changes cannot be used to activate a different vacancy snapshot.

## Preserved boundaries
- Does not change applicant eligibility, hiring, salary, vacancy capacity, five-tier positions, contracts, employment, membership or enrollment.
- Does not create or mutate Character identity, relationships or affinity.
- Existing unbound/legacy openings remain unbound and continue using their legacy rules.
- Existing dual-mode paths and global content restrictions are untouched.

## Verification
- Adds `test:v491b-profession-job-profile-vacancy-activation-integration`.
- The V491 domain test covers exact ID/version, active status, remaining capacity, career-track match, stale fingerprint, append-only history and forged evidence.
- The V491b test verifies command registration, WorldStore action wiring, transaction-bound faction service, exact-version readback and persisted-only editor action.
- Full strict typecheck, production build and inherited PRE regression workflow remain required.
