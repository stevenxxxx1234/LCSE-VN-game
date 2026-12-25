# PRE-09/V485 — Versioned Profession Job Profile Library

## Unit identity

- Unit: `PRE-09/V485`
- Parent: `850f9215fbc9275c63d0974d70a395d2e4029bae5e09a73f4d0f4aac8a6f102c`
- Branch: `feature/pre-01-02-technique-progression`

## Delivered

- Adds an append-only Job Profile Definition catalog with immutable version records, unique IDs, monotonic revision and contiguous history starting at version 1.
- Every profile resolves against the exact historical Profession Definition ID/version and its authoritative `jobProfileIds` declaration.
- Supports single and atomic bulk creation (maximum 100), versioned updates with expected-version checks, duplication, filters/current resolution and append-only retirement.
- AI-created profiles are proposed-only. AI updates may refine descriptive text but cannot alter locked profession binding, career grade, skill and resource requirements.
- Duplicated profile IDs must be pre-registered in the pinned Profession Definition snapshot; no cross-profession resource/profile copying is performed.
- Active lifecycle transition is blocked until the future vacancy/employment binding gate is implemented.

## Preserved boundaries

The catalog is a reusable profession-level job standard. It is not an employer-specific `FactionJobOpening` and is not a live `types.Profession` employment contract. It does not post vacancies, appoint/hire Characters, set/pay salary, create schedules or mutate faction five-tier positions. Existing membership, faction position, `professionalService` and contract authorities remain unchanged.

## Verification

Adds `test:v485-profession-job-profile-library` for create/bulk-create atomicity, exact Profession Definition snapshots, resource ID registration, history/version conflicts, duplication, retirement, AI locks and activation gating.


## V485 exact Profession fixture selection correction

The Profession Definition resolver returns the whole current catalog, including canonical seed definitions. The V485 fixture now selects its custom Profession Definition by exact ID instead of using the first sorted row. The production snapshot validation is unchanged.


## V485 activation lifecycle assertion sync

V491 formalizes activation as an explicit append-only transition. The earlier V485 regression now asserts the generic update path rejects any lifecycle change with `LIFECYCLE_CHANGE_REQUIRES_EXPLICIT_TRANSITION`, rather than expecting the older activation-only error. The stricter generic lifecycle lock is unchanged.
