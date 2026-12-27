# PRE-09/RES-06 — Physical Profession Book Item Binding Ledger

## Status
**Domain ledger, inventory-authoritative transaction service, WorldState persistence, SaveBundle validation, Course enrollment evidence integration and Book Library UI binding controls implemented; full workflow acceptance pending.** This unit is deliberately narrower than physical-item acquisition, inventory transactions, course enrollment, book study, or qualification issuance.

## Unit identity and non-duplication boundary
- Extends PRE-09 resource work RES-01 through RES-05; it does not create a second Book catalog or alter Job Profile / Course / Facility / Qualification reference authorities.
- Uses the existing ProfessionBookDefinitionV1 and immutable Profession / Book version records.
- Owns only the append-only association between an already-existing physical ItemType.PROFESSION_BOOK instance and an exact active Book Definition version.
- This is distinct from V340/V342 NPC book-study rules and V398/V399 technique-book progression. Those existing learning and cultivation mechanisms remain authoritative and are not replaced or reinterpreted here.

## Contract implemented
- Physical binding accepts only an existing item with ItemCategory.BOOK and ItemType.PROFESSION_BOOK; it does not mint or grant an item.
- Binding pins exact Book Definition ID/version and exact Profession Definition ID/version, plus the active lifecycle facts captured at bind time. Later Book/Profession retirement does not invalidate the historical bind/unbind ledger.
- Each physical item has an append-only per-item binding sequence (bind / unbind) with monotonic bindingVersion, actor ID, world hour and 64-bit deterministic item fingerprint.
- Binding requires the exact Book and Profession snapshots to be active and the Book Definition to validate against its pinned Profession snapshot.
- Unbinding is optimistic-version guarded; stale unbind attempts fail closed.
- Current bindings are derived from the latest record per physical item. Historical records remain intact.
- Enrollment evidence resolution distinguishes RESOLVED, UNKNOWN, and CONFLICT; missing instances remain UNKNOWN, while duplicate physical IDs, mutated item fingerprints, non-monotonic per-item world time, malformed ownership snapshots and conflicting data fail closed.
- Required Book IDs must be valid and unique.

## Explicit authority boundary / not yet claimed
- The service verifies that the actor is a unique current character, that the physical item is present exactly once in that actor's authoritative bag, and that the entire inventory/equipment/system ownership graph passes the existing unique-item ownership validator. Binding/unbinding is executed as an existing item.transaction command inside the cross-store authoritative transaction, with optimistic WorldVersion and binding revision checks plus authoritative readback.
- Binding state is now an additive WorldState field and is validated during SaveBundle export/import. Existing saves that omit the field remain compatible and resolve to an empty ledger. Cross-store undo/recovery relies on the existing TurnTransaction snapshot boundary and still requires integrated regression acceptance.
- It does not change Qualification requiredBookIds semantics: Qualification evidence still requires completed Book-study evidence (study receipt, completion time and ability evidence), not mere physical possession. The new ledger is not used to fabricate that evidence.
- It does not create physical books, grant profession skills, fabricate study/completion receipts, or grant credentials.
- The pure resolver consumes caller-supplied ownedItems and allItems; the Course enrollment service supplies snapshots from the existing inventory stores after the global ownership validator passes. Evidence resolution remains distinct from the authorization to bind.
- Course enrollment now materializes ownedBookIds from the exact active Book Definition binding and the candidate's current authoritative inventory/equipment snapshot. Missing instance/binding or conflicting ownership remains UNKNOWN; a valid binding owned by another character does not satisfy the candidate's requirement.
- The existing Book Library UI exposes bind controls only for an active selected Book Definition and physical Profession Book items already in the protagonist's bag; its unbind list includes bindings to superseded/retired historical versions so those instances cannot become permanently stuck. It does not create, duplicate, move or consume items.
- Existing item transactions preserve binding identity through transfer and recycling-to-system-pool. They now reject sale, permanent system cleanup and crafting-material consumption while the physical book remains bound; the user must unbind it first. This prevents a destructive item path from leaving a dangling binding reference.
- No NPC autonomous learning, teacher accreditation, issuer registry, or Facility instance/access behavior is introduced.

## Files
- domain/professionBookItemBindingRules.ts
- tests/pre09-res06-profession-book-item-binding.test.mjs
- package.json
- .github/workflows/verify-pre-01-02-technique.yml

## Verification
- npm run test:pre09-res06-profession-book-item-binding\n- npm run test:pre09-res06-profession-book-binding-service\n- npm run test:pre09-res06-book-binding-save-bundle\n- npm run test:pre09-res06-book-binding-ui\n- npm run test:v514-profession-course-offering-service\n- npm run test:v237-system-inventory
- Full PRE workflow run after this unit's latest commit is required before marking this unit accepted.
- Coverage includes active exact-version binding, duplicate bind rejection, unbind/rebind sequence, stale-version rejection, invalid item/book/actor/time rejection, missing-instance UNKNOWN, valid ownership readback, duplicate-instance CONFLICT, and fingerprint/ownership mismatch CONFLICT, and per-item chronology monotonicity.

## Next closure work
1. Add WorldState/SaveBundle persistence using the existing optional-field backward-compatibility conventions.
2. Add one authoritative item-binding command/service that proves the actor's item ownership from the existing inventory authority, uses optimistic revision checks and authoritative readback, and never bypasses item transfer/equipment transaction invariants.
3. Integrate resolved physical-book evidence into the existing course enrollment / qualification evidence evaluation without changing V475/V493/V515 authority or NPC book-study behavior.
4. Add save/load, undo/recovery, duplicate ownership and item transfer regression coverage before accepting the integrated RES-06 unit.