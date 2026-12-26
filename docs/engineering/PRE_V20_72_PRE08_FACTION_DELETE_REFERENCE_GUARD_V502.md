# PRE-08/V502-R1 — Faction deletion incoming-reference guard

## Defect
The faction identity deletion service already rejected deletion when other factions used the target as a headquarters or diplomacy target, but it did not check the V430 organization graph's incoming parent, controller, or equity-holder references. Removing a referenced Faction could therefore leave a dangling stable FactionId edge.

## Rule and service
`findFactionOrganizationReferenceBlockers(worldCountries, targetFactionId)` scans the canonical world Countries and returns deterministic incoming references from all other factions:
- organizational parent (`parentFactionId`);
- explicit command/controller (`controllerFactionIds`);
- equity ledger when `holderKind === 'faction'`;
- headquarters reference;
- diplomacy target.

`deleteFactionOrganization` calls this preflight before `removeWorldFaction`; any reference blocks deletion and reports the source faction and relationship kind. The target's own outgoing references disappear with the target and do not block its deletion.

## Preserved semantics
- Parent hierarchy, explicit command/control, and equity holdings remain distinct.
- No equity percentage is converted into control authority.
- No implicit reparenting, equity reassignment, controller transfer, or diplomacy cleanup is performed.
- Geographic movement retains the same FactionId, so organization graph edges do not need rewriting solely because a faction changes Country/City.
- Transfer, merge and save-import/restore semantics are not changed by this unit.

## Tests and remaining work
- Existing V430 organization graph tests now also cover the shared incoming-reference read.
- `tests/v502-faction-delete-reference-guard.test.mjs` covers all five reference types, deterministic ordering, unreferenced target, invalid target input, and confirms the deletion service runs preflight before removal.
- Current full CI #937 for the updated HEAD is pending; no V502 pass claim is made yet.
- Faction merge and import/restore reference compatibility still need dedicated source audit and integration tests before PRE-08 can close.
