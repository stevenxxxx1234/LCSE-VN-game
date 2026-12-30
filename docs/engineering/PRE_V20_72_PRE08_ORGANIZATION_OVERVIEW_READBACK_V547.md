# PRE-08/V547 — Organization hierarchy readback in the Faction panel

## Unit identity

- Unit: `PRE-08/V547`
- Scope: read-only, authoritative parent/child organization overview in the existing Faction detail panel.
- Reuses V430 `Faction.organizationStructure`, V431 `FactionOrganizationEditor` / `saveFactionOrganization`, V502 deletion guards, V506 FactionId reference closure, V508 CharacterId equity closure and V509 initial snapshot identity rebinding.
- This unit does not add another organization model, editor, store, command, or relationship authority.

## Requirement gap

The V20.72 expansion (pages 36–37) requires the faction panel to show an organization's parent branch/headquarters, direct subordinate branches/subsidiaries, and whether the relationship is explicit management/control or merely an equity relationship. V430 already supplied the multi-level domain graph; V431 supplied editing and authoritative save/readback. The main Faction detail panel still showed only geographic registration and did not display the organizational parent/children together, so users could configure the graph but could not inspect the group structure at a glance.

## Implementation

- Added `getFactionOrganizationOverviewV1` as a read-only projection in the existing `factionOrganizationStructureRules.ts`.
- The projection validates the complete FactionId graph and CharacterId equity references before returning any relationship. Invalid graphs return `INVALID` with no partial/guessed edges; missing faction returns `NOT_FOUND`; legacy records without the optional structure remain `UNCONFIGURED`.
- The projection resolves parent, direct children, explicit controllers and equity holders strictly by stable FactionId/CharacterId. It reports whether the parent is explicitly listed as a controller and whether the current faction is explicitly listed as a child's controller. It never derives control from parentage or majority shareholding.
- Added `FactionOrganizationOverviewPanel` to the existing Faction detail view. It displays node kind, parent, direct children, explicit control mode/controllers and equity holdings. Geographic registration remains separately displayed.
- The existing `FactionOrganizationEditor` remains the only editor; its `saveFactionOrganization` service continues to validate the complete resulting graph and perform authoritative commit/readback.
- No changes to A/B/C membership, employment contracts, territory hierarchy, character/relationship authority, dual-mode behavior, content policy, or old-save migration.

## Verification

- Added `tests/v547-faction-organization-overview.test.mjs` and `test:v547-faction-organization-overview`.
- Added a blocking PRE workflow step and artifact report path.
- Covers multi-level HQ→regional branch→local branch, HQ→subsidiary, direct children, parent readback, explicit controller readback, 30% controlled subsidiary, 60% majority-owned but explicitly uncontrolled subsidiary, CharacterId equity-holder names, invalid graph fail-closed, missing CharacterId fail-closed, unknown FactionId and legacy unconfigured behavior.
- Source guards verify the overview is integrated into the existing Faction detail panel and does not replace the existing editor.
- Added a real Chromium fixture to the existing PRE-stage browser recovery workflow. It mounts the production Faction detail overview and verifies direct branch/subsidiary readback, explicit operational control vs parent-only relationship, 60% equity without inferred control, and CharacterId equity holder name resolution.
- Browser workflow Run #66 (`52833012431`) on commit `e197a536...` passed all 12 job steps. The real Chromium log confirms `PRE-08/V547 Faction panel organization parent/children, explicit control/equity separation and CharacterId readback — PASS`.
- Full PRE workflow Run #1498 (`52833012483`) is queued on the same code commit and will run the V547 domain/source gate plus all PRE regressions. The later `fbcb745...` commit only updates documentation.
- **Status: IMPLEMENTED / REAL_CHROMIUM_CI_VERIFIED / FULL_PRE_CI_PENDING.** Do not mark PRE-08 or the PRE stage accepted until V547's full PRE gate and the complete current-code workflow pass.
