# R1 Candidate Patch Review Register — PRE-V20.72.0

Purpose: prevent broad, unreviewed candidate changes from being treated as accepted implementation.  
Baseline: R1 SHA-256 `ca012c5fc0012f5bcd605c119699377d1f90e8642aa2f7ff5ac2fc7e6130ee31`.  
Candidate worktree: `/mnt/data/work/r1`.  
Clean baseline: `/mnt/data/work/r1-clean`.  
Status: inventory complete; file-by-file semantic review in progress; **no candidate source code in this register is accepted for release**.

## 1. Path-diff facts

Recomputed by byte comparison of the clean R1 extraction and isolated candidate:
- Clean source file paths: 1,248.
- Candidate source file paths: 1,255 (excluding extraction-recovery helpers).
- Added candidate source files: 7.
- Modified existing files: 52.
- Deleted files: 0.
- Three extraction-recovery artifacts are excluded from source review: `_archive_anomalies.json` and `_archive_anomalies/zip-entry-383.bat`, `_archive_anomalies/zip-entry-891.bat`.
- Modified existing source/test files: 52. Added source/test files: 7. Total reviewable source/test differences: **59 paths**.

This corrects older patch notes that said 27, 58 or 51/7 files. The currently reviewed source patch is `/mnt/data/work/patches/pre-v20.72.0-r1-candidate-current.patch`, SHA-256 `e324f0256837df7e0bec726880bce37a42366ac086bc1ae5d2503d062d193102`; it excludes generated `.test-build`, dependencies, dist and ZIP extraction recovery artifacts. The patch set remains broad and needs subsystem-by-subsystem approval. No full source commit has been pushed to GitHub.

## 2. Review priority and path inventory

### P0 — technique semantic core; must be reviewed together

| Path | Change area | Required semantic review |
|---|---|---|
| `domain/abilityCatalog.ts` | Book parsing / AbilityRecord construction | Potential rank vs attained runtime rank; book upgrades; legacy normalization; all categories |
| `domain/abilityRules.ts` | Learning / training / validation | Learning gates vs explicit minimum rank; cultivation ceiling; proficiency; non-technique compatibility |
| `domain/techniqueRules.ts` | Effect profile / progression / runtime resolution | One source of truth for actual effect rank; caps; mastery realms; 超然境; mode/scope invariants |
| `services/abilityService.ts` | Player ability services | learn/train/equip/forget/reset flows; authoritative writes; readback and save. Candidate now checks female-only eligibility in `setActivePracticeMethod` before command and again against the current character inside the mutation. |
| `domain/npcPracticeRules.ts` | NPC practice contract and training | Contract versioning, snapshot inputs, retries, active-use idempotency, Spirit cap |
| `domain/npcBookStudyRules.ts` | NPC book study | Book potential vs learned runtime state; explicit prerequisites; no accidental rank gate |
| `domain/npcInsightRules.ts` | NPC insight candidates | Potential rank creation; female/dual branch correctness; cultivation/spirit semantics |
| `domain/numericCalculationRules.ts` | Numeric projection | Whether all runtime effect consumers use the shared capped state; rounding and caps |
| `types.ts` | Ability model / save typing | Optional field compatibility and stable serialized shape |
| `domain/v213ModelExtensions.ts` | Persisted extensions | Versioning, fallback, old-save round-trip |
| `domain/version.ts`, `VERSION` | Release metadata | Ensure package version and display version agree without save migration |
| `package.json` | Scripts/dependencies | Test inventory, no accidental dependency behavior change |

**P0 acceptance questions**
- A rank-3 character can learn, possess, equip and select a rank-7 method; the method starts at runtime 1 and can function through runtime rank 3.
- No hidden path rejects this solely because the potential exceeds cultivation tier.
- Explicit `minimumCultivationTier`, enlightenment, aptitude, element and prerequisite conditions remain independently enforced.
- Spirit method effective rank cannot exceed potential, attained mastery, cultivation rank or spirit rank.
- The character's current cap does not destroy saved potential/mastery; breakthrough resumes progression.
- Non-technique combat skills and professions preserve their historical semantics.
- All passive, active, battle snapshot, NPC, faction-academy and UI consumers use consistent effective runtime state.

### P1 — combat integration and skill effect consumers

| Path | Change area | Review needed |
|---|---|---|
| `domain/combatAbilityExecutor.ts` | Active ability execution | Potential/runtime caps, dual-scope rejection, old combat skill behavior |
| `domain/combatSnapshot.ts` | Snapshot stats | Runtime effects reflect current cap; deterministic snapshot/replay |

### P1 — NPC and faction learning / academy / library integration

| Path | Change area | Review needed |
|---|---|---|
| `services/factionAcademyService.ts` | Offer learning / academy | Offer rank vs potential vs running rank; course state and readback |
| `domain/factionAcademyRules.ts` | Admission/learning rules | Explicit admission conditions remain distinct from technique runtime cap |
| `domain/factionLibraryRules.ts` | Faction library | Canonical library reference and offer snapshot compatibility |
| `services/factionLibraryService.ts` | Library purchase/selection | Item ownership, price, inventory and technique definition consistency |
| `services/factionIdentityService.ts` | Organization/identity | Why this file changes alongside techniques; preserve existing identity semantics |
| `domain/learningSourceRules.ts` | Learning-source validation | Learning-source access vs skill potential; keep eligibility separate |

### P1 — new technique library candidate (not accepted until end-to-end UI verification)

| Path | Change area | Review needed |
|---|---|---|
| `domain/techniqueLibraryRules.ts` | New canonical definition rules | Stable ID/version, lifecycle, references, schema, category/mode validation |
| `domain/v386TechniqueLibraryExtensions.ts` | Schema/persistence extensions | Old save migration, optional defaults, no duplicated authority |
| `services/techniqueLibraryService.ts` | New library application service | Authoritative create/edit/retire path, transaction, events, readback |
| `components/TechniqueLibraryManager.tsx` | New UI | Batch errors, validation, reference protection, no UI-only authority |
| `components/CharacterScreen.tsx` | Character UI | Display potential/runtime/mastery correctly; current candidate now displays runtime rank, potential rank and mastery realm in main/spirit selection, and disables female-only/dual-only options for ineligible characters; do not change established panels unnecessarily |

### P1 — existing UI, store and command paths (high regression sensitivity)

| Path | Change area | Review needed |
|---|---|---|
| `components/FactionOrganizationEditor.tsx` | Faction editor | Check whether technique integration requires this; no admission UI regression |
| `components/FactionScreen.tsx` | Faction screen | Preserve character/organization click and panel behavior |
| `components/InventoryScreen.tsx` | Inventory/equipment | High-potential ability selection/equipment must work without level gate |
| `stores/useWorldStore.ts` | Store API | Store write ownership, rollback/readback; no parallel truth |
| `domain/gameCommand.ts` | Command contracts | Preserve command identity, idempotency, preconditions and versions |

### P0 — global policy and cross-domain files; must not be changed without an explicit proof

| Path | Change area | Review needed |
|---|---|---|
| `domain/worldContentPolicy.ts` | Global content policy | Highest-risk protection. Verify every candidate addition remains at least as restrictive; no weakening or bypass |
| `services/actionHandler.ts` | Central action orchestration | Highest-risk existing flow. Verify dual-mode dispatch and action sequencing are byte/behavior invariant except proven additions |
| `domain/equipmentRules.ts` | Equipment eligibility | Preserve old slots/bonuses; gender checks need correct category and entry-point scope |
| `domain/lcse/domainOperationReadiness.ts` | LCSE readiness | No unapproved production write capability or altered command readiness |

### P2 — tests and source guards

Existing tests modified:
- `tests/v210-item-ownership.test.mjs`
- `tests/v213-domain.test.mjs`
- `tests/v215-foundation.test.mjs`
- `tests/v220-p1-write-boundary.test.mjs`
- `tests/v228-save-preflight-source-guards.test.mjs`
- `tests/v231-faction-ui-source-guards.test.mjs`
- `tests/v235-global-world-content-policy.test.mjs`
- `tests/v235-global-world-content-source-guards.test.mjs`
- `tests/v242-launcher-and-initialization.test.mjs`
- `tests/v247-world-policy-and-setup-regression.test.mjs`
- `tests/v249-target-video-template-regression.test.mjs`
- `tests/v306-persisted-provenance-resolver.test.mjs`
- `tests/v308-profession-hire-runtime-isolation.test.mjs`
- `tests/v311-persisted-provenance-production-wrapper-positive.test.mjs`
- `tests/v314-persisted-provenance-wrapper-negative.test.mjs`
- `tests/v317-combat-ability-executor.test.mjs`
- `tests/v318-combat-ability-round.test.mjs`
- `tests/v335-technique-runtime.test.mjs`
- `tests/v336-npc-practice-rules.test.mjs`
- `tests/v340-npc-book-study-rules.test.mjs`
- `tests/v384-ability-service-store-api.test.mjs`

New tests:
- `tests/v385-technique-potential-runtime.test.mjs`
- `tests/v386-technique-library.test.mjs`
- `tests/v386-technique-library-source-guards.test.mjs`

Test changes must be reviewed to ensure the expected contract is based on the stage document and real domain behavior, not merely modified to make candidate code pass.

## 3. Separate risk findings requiring PRE trace links

### Content policy and profession aliases

The R1 profession/skill catalogue contains historical subcategory labels such as `烹饪与营养`, `营养膳食` and legacy alias `灵膳`. The project content boundary prohibits adding a food production/supply profession chain and prohibited raw materials. This must be investigated across:
- legacy profession/ability records and imported saves;
- current profession/skill UI and editable catalog;
- NPC generation, profession selection and promotion;
- templates, generated job openings and world evolution;
- historical narratives/archives (do not rewrite old history).

Do not simply delete the legacy values or rename old save data. The proper change must prevent new disallowed content while preserving historical records and the rest of the UI.

### Dual-cultivation scope

The candidate separates dual-scope bonuses from ordinary passive cultivation but the production dual-scene settlement caller has not been verified. Keep the existing dual-mode dispatch and participant selection intact. Do not mark PRE-04 done until the existing scene flow, selected skills, participants, time, both characters' cultivation, transactions, readback and rollback are all covered.

### Faction identity / hiring

Candidate changes touch faction identity alongside technique/library work. This is a separate domain; do not accept those changes until a concrete PRE-06/07/08/10 requirement can be traced to them and full identity/membership/employment/UI/old-save regressions pass.

## 4. Review status ledger

| Review item | Status |
|---|---|
| Baseline archive integrity/hash | VERIFIED |
| Diff path inventory | VERIFIED |
| P0 technique semantic review | IN_PROGRESS |
| P1 combat runtime review | NOT_STARTED |
| P1 NPC/faction learning review | NOT_STARTED |
| New technique library service/schema/UI review | NOT_STARTED |
| P0 world content policy review | NOT_STARTED |
| P0 actionHandler / mode-flow invariance | NOT_STARTED |
| Save migration/readback and rollback review | NOT_STARTED |
| Full targeted and cross-domain verification | NOT_STARTED |
| Browser / Windows runtime verification | NOT_STARTED |
| GitHub source import | BLOCKED / capability path not yet available |
| PRE-01 through PRE-12 acceptance | NOT_ACCEPTED |

## 5. Change acceptance rule

A candidate file is accepted only after:
1. Its exact PRE requirement ID is named.
2. The original R1 path and candidate diff are reviewed.
3. Existing game intent and behavior are frozen with regression coverage.
4. All actual consumers and authoritative write/readback paths are identified.
5. Save migration/backward compatibility is tested.
6. Positive, negative, boundary and failure-path tests pass.
7. A full application build and relevant real runtime checks pass.
8. The change is isolated into a small commit with a rollback point.

No candidate code is accepted merely because its source compiles or its own new tests pass.


## 6. Latest narrow correction after the candidate path inventory

- `services/abilityService.ts#setActivePracticeMethod` previously validated the ability/slot and life status but did not call the shared `assertAbilityGenderAccess`. A male character could therefore select a female-only main/spirit method in the active slot even though runtime projection would ignore it. The method now checks the same centralized eligibility in preflight and again inside the authoritative mutation; the existing command, slot, readback and clear-selection behavior are unchanged.
- The CharacterScreen main/spirit selection now labels current runtime rank separately from potential rank, includes the mastery realm, marks female-only/dual-only scope and disables incompatible options. This does not alter the scene dispatcher or existing双模式 route.
- Freshly passed targeted commands: `test:v384-ability-service-store-api`, `test:v385-technique-potential-runtime`, `test:v335-technique-runtime`, `test:v336-npc-practice`, `test:v338-npc-insight-rules`, `test:v340-npc-book-study-rules`, `test:v360-spirit-progression`, `test:v371-faction-membership-confirmation-ui`, `test:v239-dual-mode-preservation`, `test:v235-global-content-policy`, `test:v386-technique-library`, `test:v386-technique-library-source-guards`.
- A TypeScript transpile-only syntax check of `components/CharacterScreen.tsx` also passed. This is not a full component typecheck or browser rendering check.
- The test verifies the authoritative preflight and in-mutation gender checks. It does not certify full PRE-05; item ownership/use semantics and all entry points still require the separate audit in the stage matrix.


### PRE-02 numeric progression edge case

- The progression implementation previously clamped accumulated progress to 100 before calculating tier transitions, discarding overflow when many successful active uses were credited in one training action.
- It now carries overflow across each completed running rank up to the effective ceiling and clamps only at the final current ceiling. This preserves the staged “each rank needs a completed progress bar” logic and avoids losing earned progress.
- The regression uses an input that produces >100 progress and confirms exact rank advancement, carry remainder, and idempotent use watermark. `test:v385-technique-potential-runtime` and `test:v336-npc-practice` pass.
