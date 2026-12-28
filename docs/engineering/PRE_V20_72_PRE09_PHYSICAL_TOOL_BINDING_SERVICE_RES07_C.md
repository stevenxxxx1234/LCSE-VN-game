# PRE-09/RES-07-C — Inventory-authoritative physical Profession Tool binding

## Unit boundary
RES-07-C adds the authoritative mutation boundary for the RES-07-A ledger and prevents active physical Tool bindings from being destroyed by existing item transaction paths. It reuses the existing Character identity, inventory ownership validator, authoritative mutation/TurnTransaction and WorldStore.

## Delivered
- Bind/unbind commands require one living stable Character actor and exactly one matching physical Tool item in that actor's own inventory.
- Global item ownership is validated across player inventory, NPC inventories, system pool and equipped items before mutation.
- The service re-reads actor, ownership, binding revision, catalog state and world time inside the authoritative mutation, then validates and reads back the committed append-only ledger.
- Existing permanent system cleanup, sale and crafting-material consumption paths reject active bound Tool item IDs before and during commit.
- Transfer and recycle remain allowed: they move the same physical instance and do not destroy it or erase the binding. Ownership evidence is resolved against current inventory ownership separately.
- Tool item mutation does not create a parallel inventory or bypass existing item transaction semantics.

## Verification
- Dedicated RES-07-C service test verifies authoritative command identity, revision conflict, living actor requirement, ownership uniqueness, bind/unbind and readback.
- V237 system-inventory regression now checks Tool guards at cleanup, sale and crafting preflight/commit, and explicitly verifies transfer/recycle are not blocked.
- Full repository verification workflow is the acceptance gate.

## Remaining work
This unit does not provide player-facing Tool binding UI, Course enrollment integration using RES-07 evidence, NPC/tool acquisition workflows, or Facility/software/license evidence for non-portable Tool kinds. RES-07 and PRE-09 remain open.
