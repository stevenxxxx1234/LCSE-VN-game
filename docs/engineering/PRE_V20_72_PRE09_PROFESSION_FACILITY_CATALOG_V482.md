# PRE-09/V482 — Profession Education Facility Blueprint Catalog

## Unit identity

- Unit: `PRE-09/V482`
- Parent: `decce5aadf13cdb118ad91d727a5a21bba9b3b9194a2e626fbaf09c17c270a3c`
- Branch: `feature/pre-01-02-technique-progression`

## Delivered

- Adds a typed, append-only Profession Facility Blueprint catalog, separate from a physical building or a Spatial Graph location.
- Each blueprint pins an exact Profession Definition ID/version and career track. Skill-node, course, qualification, book and tool references must already be part of that profession snapshot.
- Defines facility kind (school, classroom, workshop, practice center, testing center or library), learner/instructor/staff capacity, concurrent course capacity, operating world-hours/cycle, delivery modes, access policy, service capabilities and tags.
- Adds create, atomic bulk-create, update, duplicate, filter, reference readback and append-only retirement, with optimistic version checks and AI locked-field checks.
- A definition cannot be promoted to `active` until a future world-instance/build authorization gate is provided. The catalog can contain draft/proposed blueprints only; it cannot claim a building exists.
- All text reuses the existing profession content-policy validator. It adds no animal/food/cooking or new material/production mechanics.

## Preserved boundaries

- This is a profession facility design, not an actual building, school, room or world location.
- It does not add coordinates, MapNode, territory ownership, spatial routes, travel, inventory items, staff Characters, course sessions, learner enrollment, tuition, time advancement, skill grants or qualification issuance.
- Existing faction academy/learning Offer flow, owned-book study, employment and World Map absence are preserved.
- The later V20.74 Spatial Graph must supply real place identity before any facility instance may be built or placed.

## Verification

Adds `test:v482-profession-facility-catalog`, covering profession snapshot binding, skill/course reference validation, career-track checks, capacity rules, global content policy, append-only history, stale version rejection, activation evidence gate, AI locked fields, duplicate and retirement.


## V482 duplicate-ID fixture correction

The domain and editor intentionally require every Facility Blueprint ID to be pre-registered in the owning Profession Definition's `facilityIds`. The duplicate-path fixture now registers the copy ID in the Profession Definition before exercising the duplicate operation. The production gate remains unchanged; duplicating a blueprint does not bypass the profession-authoritative resource list.
