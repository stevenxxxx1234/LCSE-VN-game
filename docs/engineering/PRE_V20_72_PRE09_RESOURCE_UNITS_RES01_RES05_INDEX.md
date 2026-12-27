# PRE-09 resource engineering unit index — RES-01 through RES-06

Checkpoint branch: `feature/pre-01-02-technique-progression`. This index identifies units, not a PRE-09 or pre-V20.72.0 acceptance certificate. The historical filename still says RES01_RES05; the content now includes RES-06. The authoritative source and current CI must be checked at the actual branch HEAD.

| Unit | Commit introducing unit | Scope | Primary verification |
|---|---|---|---|
| PRE-09/RES-01 | bf5cc63a97411d5f0dd5d91cf54eb75e850249c6f8ac1fa0374bb34e1b9d73d6 | Separate Book/Tool metadata catalogs, shared validation and history | tests/pre09-resource-book-tool-catalogs.test.mjs |
| PRE-09/RES-02 | a58c9bca90bc5972a593647021c25b039e2ca5a4265df98045c30d21c23a52cb | WorldStore commands and SaveBundle optional catalogs | tests/pre09-res02-resource-library-store-save.test.mjs |
| PRE-09/RES-03 | 18dce2f3b8e7309384ac76cc774179c1f988d8ab028901baa458b6d8dbcf2d98 | Job Profile book/tool reference resolution | tests/pre09-res03-job-profile-book-tool-bindings.test.mjs |
| PRE-09/RES-04 | 0ad77283059b420b90929412f4ba1a84ee9ba3570f6b0c9105158d5c0cf3500d | Shared metadata editor and profession library entry points | tests/pre09-res04-resource-library-ui.test.mjs |
| PRE-09/RES-05 | 7297cede4d3b01dc3b9b156406987ab17218c5ec86cd1b12d52881ee804a49f6 | Course/facility/qualification resource reference inspection | tests/pre09-res05-resource-consumer-bindings.test.mjs |
| PRE-09/RES-06 | da897b7f4772 (domain rules); 0e31779a6457 (ownership fail-closed); 40e36b183ac5 (fingerprint/chronology) | Append-only physical Profession Book binding, inventory-authoritative item.transaction service, WorldState/SaveBundle persistence, Book Library bind/unbind UI, Course enrollment evidence materialization, and destructive item-operation guards | tests/pre09-res06-profession-book-item-binding.test.mjs; tests/pre09-res06-profession-book-binding-service.test.mjs; tests/pre09-res06-book-binding-save-bundle.test.mjs; tests/pre09-res06-book-binding-ui.test.mjs; V514 Course enrollment integration; V237 destructive item transaction guard (full workflow pending) |

## Corrections and verification
- RES-01 test/factory/policy corrections: c86320d74b3a2fd253f9cd7e13790860f243e87eafd411bdb1df002a2ace5652, e3bfb90fa33783e8c4cc611c042dd82b6022eb66bb580c4ddfee541afb226d2d. CI run 51880522646 succeeded for the latter only.
- RES-02 correction: 32b44bbfc4ca67a5065cb5a04dbf015357f81ff7e5c5cb607b5a5df740872e37 declares WorldState fields and narrows command inputs. The earlier RES-04 run 51881079110 failed TypeScript; do not treat it as accepted.
- Corrected code checkpoint 32b44bbfc4ca67a5065cb5a04dbf015357f81ff7e5c5cb607b5a5df740872e37: CI run 51881252465 completed successfully (122 successful steps, including full TypeScript, production build and RES-01–05 tests). This verifies the listed units at that commit, not browser acceptance or the whole PRE-09 stage.
- RES-01 through RES-05 are metadata, reference, persistence and editor work. They do not instantiate physical items, grant skills, conduct study, hire staff, or establish employment. Existing book study and dual-mode rules remain authoritative.
- RES-03 extends V488 rather than replacing it; RES-05 extends the same inspector. Do not recreate parallel resource catalogs or a second reference authority.
- These unit IDs are distinct from older V484–V497 resource planning numbers. Do not infer completion from an old index or mark PRE-09 / PRE-01–12 / stage accepted without integrated acceptance.


## RES-06 acceptance boundary
- RES-06 is a separate physical-item binding unit. Its domain ledger, inventory-authoritative transaction service, WorldState/SaveBundle persistence, Book Library UI and Course enrollment possession-evidence integration are **implemented and CI_VERIFIED**.
- Run #1159 / `52053306295` verified exact code HEAD `07b4fb9644ca293ab2ef4683e1f932596b5f72da90fad2499c6ef8ad9ec85adb`; full workflow **153/153 success**. This included RES-06-R2/R3/R4/R5, V372 real TurnTransaction rollback, V237 transfer/recycle/destructive-operation regression, V514 Course enrollment integration, full TypeScript, production build and all existing technique/NPC/dual-mode/persistence gates.
- The code/test unit is closed. Manual browser/IndexedDB and Windows-device acceptance are not claimed. Qualification Book-study evidence remains a separate study-receipt requirement and is not satisfied by physical possession.
- RES-06 extends RES-01–05; it does not replace their metadata catalogs or the existing NPC book-study and technique-book progression systems. Do not recreate its ledger/service/persistence/UI as another unit.
