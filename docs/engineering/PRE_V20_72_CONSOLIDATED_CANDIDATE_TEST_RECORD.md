# Pre-V20.72.0 — Consolidated R1 Candidate Test & Change Record

Updated from the current package manifest and the actual candidate working tree. This replaces prior stale test-count and aggregate wording.

## Baseline and working-copy identity

- Authoritative archive: `VN-Simulator-V20.73.72.4-R1-Root-Cause-Fixes-Candidate.zip`.
- SHA-256: `ca012c5fc0012f5bcd605c119699377d1f90e8642aa2f7ff5ac2fc7e6130ee31`.
- The archive was re-materialized and verified: 1,271 ZIP entries; `testzip()` returned no corrupt entry.
- `/mnt/data/work/r1-clean` is the clean extracted baseline; `/mnt/data/work/r1` is the separate candidate worktree.
- The candidate differs from the clean copy in **59 paths**: 52 modified existing files and 7 new source/test files, excluding generated `.test-build`, `node_modules`, `dist`, and archive-recovery helper artifacts. The source-only diff is `/mnt/data/work/patches/pre-v20.72.0-r1-candidate-current.patch`, SHA-256 `e324f0256837df7e0bec726880bce37a42366ac086bc1ae5d2503d062d193102`. These candidate source changes are not committed to GitHub.
- GitHub branch is `work/pre-v20.72.0-preparatory-r1`; the complete R1 code tree has not yet been imported.

## Current package test inventory

From the current candidate `package.json`:
- `test:v*` scripts: **184**.
- All `test:*` script entry points: **190**.
- Serial `npm test` command directly invokes **111** `npm run test:*` tasks.

Historical evidence must not be interpreted as a complete pass:
- The local `test-batches` folder contains 112 logs from mixed first attempts, later reruns and tests whose success output does not contain a generic PASS token.
- Some of those logs capture pre-correction failures (including older V213, V220 and V249 contract expectations). Follow-up verification logs exist for several of them, but a log directory count is not a test pass count.
- A previous run of the serial `npm test` aggregate stopped at the environment's execution limit around `test:v255c-payroll-integration`. That test has subsequently passed in an individual run, but the full aggregate has not completed in one run.
- Therefore, **no claim is made here that all 184 `test:v*` scripts or all 111 aggregate tasks have passed**. They require a fresh, deterministic status ledger with exit codes.

## Candidate source-change families

The 58 path differences include:
1. Technique potential/runtime/mastery semantics, effect projection, book conversion, player training, NPC practice, NPC book study, insight and faction-academy integration.
2. Technique effect mode, female-only and dual flags, plus a local technique-library definition/service/UI candidate.
3. Combat execution/snapshot integrations that consume technique effects.
4. Version metadata and ability model/save shape extensions.
5. Faction-library and faction-identity integration.
6. Test changes across technique, combat, world-content, save/preflight, version and IndexedDB areas.
7. New V385 technique progression and V386 technique-library tests; V384 was also extended with an authoritative gender-gate regression for active method selection.

This is a broad candidate, not a single isolated fix. It must be reviewed by dependency group and then split into smaller commits. No candidate should be promoted wholesale.

## Technique rule contract

A rank-7 method may be learned, owned, equipped and selected by a rank-3 character. It starts operating at rank 1 and may operate no higher than the current character rank 3. Character breakthrough to rank 4 allows continued progression. Character rank is a runtime ceiling, **not a potential/learning/equipment gate**. Spirit-related methods also respect spirit rank as an additional ceiling. Explicit minimum cultivation/enlightenment/aptitude/prerequisite rules remain separate.

Candidate code currently models:
- `potentialTier` as potential cap; `tier` as attained/runtime rank.
- Shared effective-runtime resolution for technique effects.
- Spirit runtime cap by cultivation and spirit rank.
- Versioned technique progression with enlightenment, rank-gap, training time and idempotently credited successful active skill uses; progress beyond a completed rank now carries into the next rank instead of being truncated at 100 points, while the current final character ceiling still clamps at 超然境.
- Four ordinary mastery realms plus 超然境.
- Legacy normalization that adds `potentialTier` from the historical `tier` value without mutating the historical mastery rank.
- Technique library rules/services/UI as a candidate.

These are candidate implementation claims that still require cross-path review, not stage acceptance.

## Fresh targeted verification in this continuation

The following commands were freshly executed against `/mnt/data/work/r1` and passed:
- `npm run test:v384-ability-service-store-api` (including preflight and authoritative-mutation gender checks in `setActivePracticeMethod`)
- `npm run test:v385-technique-potential-runtime` (includes runtime/potential presentation, rank-progress overflow carry, and gender-scope UI source guards)
- `npm run test:v335-technique-runtime`
- `npm run test:v336-npc-practice`
- `npm run test:v338-npc-insight-rules`
- `npm run test:v340-npc-book-study-rules`
- `npm run test:v360-spirit-progression`
- `npm run test:v371-faction-membership-confirmation-ui`
- `npm run test:v239-dual-mode-preservation`
- `npm run test:v235-global-content-policy`
- `npm run test:v386-technique-library`
- `npm run test:v386-technique-library-source-guards`

A TypeScript transpile-only syntax check for `components/CharacterScreen.tsx` passed. This is not a full component typecheck or browser rendering verification.

These are targeted results only. They are not full technique integration, full project build, full test suite, or browser/Windows runtime verification.

## Remaining verification limits

- A fresh full per-script test status ledger for all 184 `test:v*` scripts is not yet complete.
- Serial `npm test` aggregate completion is not certified.
- Full `npm run typecheck` is not certified; the previous environment lacked Vite type definitions.
- Production `npm run build` is not certified; the previous environment lacked Vite.
- Dependency installation previously failed due DNS `EAI_AGAIN registry.npmjs.org`; R1 has no confirmed npm lockfile.
- No browser UI E2E, Windows E2E, real IndexedDB, real legacy-save migration, long-span cruise equivalence/soak or full world-autonomy soak has been certified.

## Release status

The project remains in **V20.72.0 阶段前的预备工程**. The candidate is not a phase build, not a player-ready release and not declared bug-free. It must not advance to V20.72.0 until PRE-01 through PRE-12 pass the full release gate.


## Active-method female-only boundary correction

The active main/spirit practice selector was a separate entry point from equipment/loadout. The shared authoritative service `setActivePracticeMethod` now calls the same female-only/dual access predicate during preflight and revalidates the current Character inside the authoritative mutation before writing. The CharacterScreen options also distinguish runtime rank and potential rank, show mastery realm and scope labels, and disable female-only/dual-only choices for an ineligible character. Clearing an existing selection remains available. This closes that specific selector gap; it does not establish full PRE-05 completion or add any item-consumption mechanic.


## Additional deterministic progression correction

The first candidate version clipped `proficiency + gain` to 100 before performing tier transitions. That silently discarded overflow when a long training interval or many not-yet-credited successful active uses completed more than one rank's worth of progress. The progression rule now preserves raw accumulated progress, advances all completed ranks up to the current character/potential ceiling, carries the remainder to the next rank, and only clamps at the current final ceiling. A deterministic boundary regression (100 previously uncredited successful uses, rank-12 enlightenment, character rank 3) verifies rank 1 → rank 2 with 2.94 carried progress and exactly-once use credit. Fresh V385 and V336 tests pass after this change.
