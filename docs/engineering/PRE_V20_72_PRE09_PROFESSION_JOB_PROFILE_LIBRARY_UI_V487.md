# PRE-09/V487 — Profession Job Profile Browser Library

## Unit identity

- Unit: `PRE-09/V487`
- Parent: `056e3cd7da7080af5c5c821a8f500d1c9e1257f6b185cd8567c5cfbee239a9a8`
- Branch: `feature/pre-01-02-technique-progression`

## Delivered

- Adds the canonical Job Profile Definition editor under the existing Profession Definition Library.
- Provides profession/track/search/retired filters, draft creation, versioned JSON editing, duplication and append-only retirement.
- New Job Profile IDs must first appear in the owning Profession Definition's `jobProfileIds`; the editor pins the exact profession version/track.
- Skill requirements are explicit skill-tree node IDs plus minimum skill rank; minimum career grade is a separate field. Qualification/course/book/tool/facility IDs are visible in the editable schema and validated by the V485 domain rules.
- Duplicate is blocked when the source is pinned to an older Profession Definition version; new IDs must be pre-registered in the source's exact profession snapshot.

## Protected boundaries

The editor writes only Job Profile Definition metadata. It does not publish a `FactionJobOpening`, hire/appoint a Character, create a `types.Profession` employment contract, set salaries/payroll/schedules or mutate faction positions. The profile lifecycle remains draft/proposed until the later explicit vacancy/employment evidence gate.

## Verification

Adds `test:v487-profession-job-profile-library-ui` for parent navigation, canonical catalog/store methods, profession ID registration, career/skill field distinction and vacancy/employment separation.
