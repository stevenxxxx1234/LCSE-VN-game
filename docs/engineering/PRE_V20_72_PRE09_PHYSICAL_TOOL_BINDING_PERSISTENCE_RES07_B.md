# PRE-09/RES-07-B — Physical Profession Tool binding persistence

## Unit boundary
This unit extends the RES-07-A append-only physical Profession Tool binding ledger into the existing authoritative world persistence boundaries. It does not create a second Tool catalog, inventory, Character identity, or transaction system.

## Delivered
- professionToolItemBindingState is a typed WorldStore field with an empty version-1 legacy default.
- TurnSnapshot captures the ledger and restores it with the same rollback boundary as the seven Profession catalogs.
- Snapshot validation checks the ledger against the exact saved Tool and Profession histories; missing dependencies and malformed/null payloads fail closed.
- SaveBundle validation persists the ledger inside the existing visualNovelWorldState_v2 envelope and rejects absent Tool/Profession dependencies.
- Older snapshots and SaveBundles that omit this optional ledger remain compatible.
- V372 integration regression verifies rollback restores the exact prior Tool binding ledger.

## Verification
- test:pre09-res07-tool-item-persistence
- Existing test:pre-04-pre-11-transaction-integration (V372)
- Full repository verification workflow after commit.

## Explicit non-claims / next unit
- This unit does not yet bind/unbind from live player/NPC inventories through an authoritative service.
- It does not yet guard transfer, recycle, sale, deletion, or item replacement against active Tool bindings.
- It does not yet expose Tool ownership as Course enrollment evidence or materialize workstation/software/facility/license evidence.
- Therefore RES-07 and PRE-09 remain open.
