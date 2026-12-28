# PRE-09/RES-07-E — Physical Profession Tool binding UI

## Unit boundary
RES-07-E exposes the existing RES-07-C authoritative bind/unbind service in the existing Profession Resource Library panel. It reuses the existing Tool Definition catalog and physical item inventory; no second inventory or binding authority is introduced.

## Delivered
- Selecting an active Tool Definition exposes its physical binding section in the existing resource library.
- Only currently player-owned, unbound SPECIAL / SPECIAL_EQUIPMENT item instances are offered.
- Binding pins the selected Tool Definition's exact version and current binding-ledger revision through the authoritative service.
- Current bindings for the selected Tool Definition remain visible with historical version pins and can be explicitly unbound.
- Draft/retired definitions cannot bind; workstation/software Tool kinds are explicitly excluded from physical-item binding and remain dependent on Facility/license evidence.
- UI messages clarify that binding does not create, duplicate, move or consume the physical item.

## Verification
- tests/pre09-res07-tool-binding-ui.test.mjs asserts the Tool panel's authority boundary and the authoritative service's identity/ownership checks.
- Full repository TypeScript and production build remain required; dedicated RES-07-E workflow step added.

## Remaining work
This unit only closes the player-facing binding controls. NPC tool acquisition and binding, Facility instance/access evidence, Course/Qualification integration beyond Course enrollment, browser/IndexedDB manual E2E and full PRE-09 acceptance remain open.
