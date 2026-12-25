# PRE-09/V477 — Qualification Library WorldStore and SaveBundle Integration

## Unit identity

- Unit: `PRE-09/V477`
- Parent commit: `eff1e44b02c9e6d4497fa10668d2da498bcb733651d9cbaef8d9c0caacfad6a4`
- Branch: `feature/pre-01-02-technique-progression`
- Scope: persist V476 qualification-definition history inside the existing world-state authority and validate it in complete SaveBundle import/export.

## Delivered

1. Adds `professionQualificationLibrary` to the existing persisted `visualNovelWorldState_v2`. It is not a separate store, and a legacy save with no qualification field remains valid and hydrates against the canonical empty library.
2. Adds WorldStore commands for create, bounded atomic bulk create, optimistic update, duplicate and retire. Each operation resolves the current Profession Definition catalog, binds to both qualification-library and Profession Definition library revisions, uses `commitWorldCommand` → `executeAuthoritativeMutation`, and performs full validation and authoritative readback.
3. Profession Definition create/bulk/update/duplicate/retire actions now cross-check the existing qualification library against the prospective profession catalog before committing. A profession change that removes a qualification/course/book/skill-tree reference still used by a qualification definition is rejected instead of leaving a broken cross-library snapshot.
4. SaveBundle export/import validates the optional qualification library against the Profession Definition catalog contained in the same world-state envelope. Missing legacy fields are accepted; malformed history and missing/detached profession, skill, course or book references are rejected before replacement.
5. WorldStore reset restores the canonical empty qualification library through the existing `initialState` path.

## Preserved boundaries

- Profession Definition templates and Qualification Definition records remain separate versioned catalogs.
- Qualification definitions are not Character credentials. This unit does not issue, revoke, expire or attach a credential to a Character.
- Existing academy enrollment/tuition/Ability earning, physical book ownership, NPC book study and profession hiring are not reinterpreted as course graduation or qualification issuance.
- No school, curriculum, exam, examiner, accreditation registry, employer contract or active qualification is fabricated.
- Existing story/erotic interaction dispatch, shared Character/relationship authority, female-only gates, dual-cultivation behavior and global content policy are unchanged.

## Verification

- Adds `test:v477-profession-qualification-world-store-save` and a feature-workflow step.
- Test coverage includes valid linked Profession/Qualification libraries, authoritative command and readback wiring, same-envelope export/import round-trip, optional legacy omission, empty library, corrupt record rejection, and rejection of Profession Definition updates that detach a referenced qualification/course/book.
- Feature CI includes strict TypeScript, production build, V467–V477 focused PRE-09 tests and inherited PRE regression suites. Browser E2E, Windows runtime and complete PRE-stage migration/replay acceptance remain open gates.


## V477 post-commit CI repair

The first full workflow run exposed a test-fixture error: `makeBundle` was passing a world-state patch object directly into the SaveBundle string API. It now serializes that patch through the already-defined `makeWorld` fixture helper. Production code is unchanged by this correction; the failure was in the test harness itself.
