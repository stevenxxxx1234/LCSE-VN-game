# PRE-08/V431 — Authoritative organization structure editor

## Unit identity

- Unit: `PRE-08/V431`
- Scope: expose the existing V430 organization graph for explicit editing from the Faction panel.
- Reuses `Faction.organizationStructure`, `factionOrganizationStructureRules.ts` and the existing organization transaction. Does not create another organization model or store.

## Delivered

- `FactionScreen` opens the existing `FactionOrganizationEditor` from the selected Faction detail.
- The editor supports explicit node kind (independent/headquarters/branch/subsidiary/division), parent FactionId, control mode, one or more explicit controller FactionIds, and equity holdings by FactionId or CharacterId.
- Branch parent is kept in the explicit controller list to satisfy the V430 branch invariant; any additional controllers remain separately editable.
- Parent hierarchy, controller authority and equity holdings remain separate. A majority equity holding never auto-creates a controller; a parent relation does not imply governance or operational control.
- The editor clones the persisted structure before editing; changes are not applied to the authoritative world object until save.
- Save uses `saveFactionOrganization` inside the existing `withOrganizationTransaction` boundary. If organizationStructure is explicitly supplied, the complete resulting world graph plus CharacterId equity references is validated before `_internal_setCountries`; the committed faction is read back and compared against the requested structure.
- Removing organizationStructure is explicit. An omitted optional field on a legacy edit is not treated as a request to migrate or erase old data.
- Invalid parent/controller/equity references, cycles, missing CharacterId holders, branch control violations and equity totals above 100% fail closed.

## Verification

- Added `tests/v431-faction-organization-editor-persistence.test.mjs` and `test:v431-faction-organization-editor-persistence`.
- The test covers immutable local editor cloning, organization node/control/equity UI fields, omitted-vs-explicit-structure semantics, full reference validation before authoritative save, and post-commit readback.
- The full PRE workflow has a dedicated V431 step after V430 domain graph validation. Run #1496/#1497 include this gate; the complete workflow must finish before V431 is stage-accepted.
- Browser-level editor interaction is not claimed by this unit; V547 adds the read-only Faction detail overview, and final stage acceptance retains real-browser checks.

## Preserved behavior

- No change to A/B/C territory identity, organization membership, employment contracts, admission rules, geographic hierarchy, diplomacy, or legacy `headquartersFactionId`.
- No automatic migration of old factions to headquarters/branches.
- No automatic control inference from parentage or equity.
- No change to shared Character identity, relationship state, dual-mode or content prohibitions.

**Status: IMPLEMENTED / FULL_PRE_WORKFLOW_GATE_WIRED / FINAL_CI_PENDING.**
