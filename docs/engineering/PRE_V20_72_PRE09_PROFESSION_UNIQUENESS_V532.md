# PRE-09/V532 — Profession uniqueness candidate and world invariants

## Requirement anchor

The authoritative PRE-09 requirement requires protagonist-only professions/abilities and world-wide unique professions/abilities. A policy field in the editor is insufficient: the same definition identity must constrain candidate selection, NPC job search, final authoritative hire revalidation, transaction commit, SaveBundle, TurnSnapshot and restore.

## V532-01 — Candidate and hire gate

- Added a shared pure rule in `domain/professionUniquenessRules.ts` to resolve world-unique and protagonist-only ownership by stable CharacterId.
- Bound Job Profile eligibility and NPC job discovery use the same rule. `professionalService.hireCharacterToFaction` repeats it at initial eligibility and authoritative `beforeExecute` revalidation.
- An unbound legacy vacancy with an exact normalized unique-profession title match is blocked until pinned to an exact Job Profile. A shared skill category/subcategory alone is not identity proof for an ordinary legacy vacancy, so old manual/unspecified openings retain their prior path. If a generated-profile vacancy has only that partial skill match (including legacy `profileHash` evidence), its identity is UNKNOWN until an exact Job Profile is pinned.
- Missing/ambiguous world identity and ambiguous unpinned legacy profession contracts fail closed. Character names are never used as identity.

## V532-02 — Global invariant and persistence

- The global validator runs at authoritative TurnTransaction commit after nested writes and before archive/persistence side effects, preventing direct acquisition/generation/import paths from bypassing the candidate gate.
- TurnSnapshot/Undo restore validates the restored Character image against the restored profession-definition library, or the current authoritative fallback library for legacy snapshots.
- SaveBundle preflight validates the main save and every historical snapshot. A history snapshot without its own profession catalog is checked against the main save's catalog.
- Repeatable definitions preserve existing behavior. The rule does not change gender, dual-mode, relationship, economy or world-simulation semantics.

## Test fixture correction

The V532-01 fixture originally supplied only the terminal ability while its pinned Job Profile required prerequisite skill nodes. Commit `d510fec...` now recursively materializes the full prerequisite-node chain in the fixture. This corrects the test evidence; it does not weaken production eligibility rules.

## V532-R2 legacy vacancy identity correction

- The full workflow exposed an over-broad fallback: matching only `requiredSkillCategory` + `requiredSkillSubCategory` caused an ordinary legacy opening with a different title to be blocked as a unique profession. Those fields are shared skill evidence, not a unique profession identity.
- The candidate gate now blocks an unbound legacy opening on an exact normalized profession-title match; partial skill-only matches on generated-profile openings return UNKNOWN until the exact Job Profile ID/version is pinned. Ordinary legacy openings without generated-profile evidence preserve NOT_REQUIRED.
- The V532-01 regression fixture now explicitly covers all three cases: same-title unique legacy opening BLOCKED; ordinary legacy opening NOT_REQUIRED; generated legacy partial match UNKNOWN.

## Verification

- Targeted candidate and persistence tests are included in the full PRE workflow.
- The current active-branch full workflow Run #1469 (`52751801586`) passed the 3,600-day WorldTick step and 158 steps before failing at V532-01 on the ordinary legacy opening case; the focused diagnostic run isolated the failure to the over-broad category/subcategory fallback, not the unique-owner candidate case.
- Focused SHA-256-aware V532 candidate workflow Run #6 (`52764705837`) passed on diagnostic branch commit `3d2f321...`; the active branch now carries the same production/test correction and awaits its full PRE workflow.

**Status at 2026-12-30:** IMPLEMENTED / TARGETED_TEST_PASS / FULL_PRE_CI_RUNNING. Active full workflow Run #1475 (`52780218396`) is on the same source HEAD; it has passed 139 steps and is currently executing PRE-11/V529-01 step 140. V532-01/02 remain pending later steps 157–158. No full-CI acceptance is claimed yet.