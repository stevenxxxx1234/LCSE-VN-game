# PRE-09/V532 — Profession uniqueness candidate and world invariants

## Requirement anchor

The authoritative PRE-09 requirement requires protagonist-only professions/abilities and world-wide unique professions/abilities. A policy field in the editor is insufficient: the same definition identity must constrain candidate selection, NPC job search, final authoritative hire revalidation, transaction commit, SaveBundle, TurnSnapshot and restore.

## V532-01 — Candidate and hire gate

- Added a shared pure rule in `domain/professionUniquenessRules.ts` to resolve world-unique and protagonist-only ownership by stable CharacterId.
- Bound Job Profile eligibility and NPC job discovery use the same rule. `professionalService.hireCharacterToFaction` repeats it at initial eligibility and authoritative `beforeExecute` revalidation.
- Legacy unbound vacancies that match a unique profession title or its unique-ability category/subcategory are blocked until pinned to an exact Job Profile; ordinary repeatable legacy vacancies retain previous behavior.
- Missing/ambiguous world identity and ambiguous unpinned legacy profession contracts fail closed. Character names are never used as identity.

## V532-02 — Global invariant and persistence

- The global validator runs at authoritative TurnTransaction commit after nested writes and before archive/persistence side effects, preventing direct acquisition/generation/import paths from bypassing the candidate gate.
- TurnSnapshot/Undo restore validates the restored Character image against the restored profession-definition library, or the current authoritative fallback library for legacy snapshots.
- SaveBundle preflight validates the main save and every historical snapshot. A history snapshot without its own profession catalog is checked against the main save's catalog.
- Repeatable definitions preserve existing behavior. The rule does not change gender, dual-mode, relationship, economy or world-simulation semantics.

## Test fixture correction

The V532-01 fixture originally supplied only the terminal ability while its pinned Job Profile required prerequisite skill nodes. Commit `d510fec...` now recursively materializes the full prerequisite-node chain in the fixture. This corrects the test evidence; it does not weaken production eligibility rules.

## Verification

- Targeted candidate and persistence tests are included in the full PRE workflow.
- Run #1461 (`52734163023`) on active HEAD `d510fec...` is currently in progress; the V532-01 and V532-02 steps are pending behind the 3,600-day WorldTick soak.
- No acceptance claim is made until the exact HEAD completes all workflow steps.

**Status:** IMPLEMENTED / CI_PENDING.