# PRE-09/RES-06 — Physical Profession Book Item Binding Ledger

## Status
**Implemented and CI_VERIFIED.** Run #1159 / `52053306295` verified exact HEAD `07b4fb9644ca293ab2ef4683e1f932596b5f72da90fad2499c6ef8ad9ec85adb`; full workflow completed **153/153 success** with no failed or skipped steps. This unit is deliberately narrower than physical-item acquisition, inventory transactions, course enrollment, book study, or qualification issuance.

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
- `npm run test:pre09-res06-profession-book-item-binding`
- `npm run test:pre09-res06-profession-book-binding-service`
- `npm run test:pre09-res06-book-binding-save-bundle`
- `npm run test:pre09-res06-book-binding-ui`
- `npm run test:v514-profession-course-offering-service`
- `npm run test:v237-system-inventory`
- Run #1159 / `52053306295`: **153/153 success**, including full TypeScript check, production build, V514-03 course enrollment integration, RES-06-R2/R3/R4/R5, V372 real TurnTransaction rollback, V237 transfer/recycle/destructive-operation protection, existing NPC/dual-mode/persistence regression and verification artifact upload.
- The R4 SaveBundle test first exposed a stale assertion regex (the contract correctly rejected malformed state with the standard persisted-field-format error). The test was aligned to the actual fail-closed contract; no production behavior was weakened.
- V372 integration exercises a real TurnTransaction rollback and asserts the exact pre-transaction binding ledger is restored with no Undo entry. V237 asserts that transfer/recycle preserve the same physical identity while sale, permanent cleanup and crafting consumption reject bound items.
- This establishes code/test/CI closure; it does not claim a manual browser/IndexedDB end-to-end session or Windows device acceptance.

## Closure and remaining boundaries
- RES-06 implementation scope is closed and indexed; do not recreate its ledger, service, persistence or UI as another unit.
- The unit intentionally does not mint physical books, issue study receipts, grant skills, fabricate course completion or qualification credentials, create NPC learning automation, or introduce Facility instance/access behavior.
- If future physical book acquisition, trade/market or NPC inventory automation is added, those systems must preserve the item ID and binding association through existing ownership transactions; any destructive path must use the same guard.