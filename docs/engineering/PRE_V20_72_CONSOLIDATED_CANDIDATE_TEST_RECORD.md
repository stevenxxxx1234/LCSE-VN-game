# Pre-V20.72.0 — Consolidated R1 Candidate Test & Change Record

Updated after recovery and the technique progression correction. This record supersedes earlier test-status wording where it differs.

## Baseline and repository status

- Authoritative source archive: `VN-Simulator-V20.73.72.4-R1-Root-Cause-Fixes-Candidate.zip`.
- SHA-256: `ca012c5fc0012f5bcd605c119699377d1f90e8642aa2f7ff5ac2fc7e6130ee31`.
- Candidate edits remain in an isolated local working copy derived from R1. The original R1 archive is unchanged.
- The GitHub branch `work/pre-v20.72.0-preparatory-r1` currently contains engineering documents only; the full R1 source tree has not yet been imported into the repository. No code has been pushed to `main`.

## Technique-system candidate changes

1. Added `potentialTier` as the book/technique potential ceiling. Newly learned potential-ranked techniques start at runtime/mastery rank 1. Learning, ownership, equipment and selection are not rejected solely because the character's cultivation rank is below the book potential. Existing explicit `minimumCultivationTier`, enlightenment, aptitude, element and prerequisite gates remain separate.
2. Added one shared effective mastery/runtime resolver for passive projection and active combat execution. Ordinary methods are capped by `min(potentialTier, cultivationTier)`; spirit methods by `min(potentialTier, cultivationTier, spiritTier)`. The stored potential/mastery record is not rewritten downward when the character is below a previously saved mastery rank.
3. Added a deterministic technique-only progression ruleset. The candidate formula uses 1.00 base proficiency point per training hour, +10% per enlightenment rank above rank 1, +20% per rank of gap between the running technique and the character's current supported ceiling, and +1.00 point per successful active use not previously credited. `masteryUsesProcessed` prevents double-counting after retries/save-load.
4. Retained the four ordinary mastery realms (初境、中境、后境、大圆满). Completing 大圆满 at the current runtime ceiling unlocks `subTier=5` (超然境), which applies a 1.25× multiplier to the derived technique bonus fields. After character breakthrough, the effective state rolls forward to the next runtime rank at 初境; the next successful training write persists it.
5. Player training, NPC practice contracts, faction-academy learning, book learning, NPC book study, insight-created techniques, combat execution and the CharacterScreen runtime display have been updated to use the separated potential/runtime semantics. NPC practice contracts were versioned to V2 and now snapshot enlightenment and uncredited skill uses.
6. Dual-cultivation bonus leakage from ordinary passive cultivation was isolated from the general runtime projection. The dedicated dual-scene resolver exists, but a production scene-settlement caller has **not yet been wired**. Therefore the dual-cultivation portion of the preparatory scope remains incomplete and is not release-ready.
7. `VERSION` and `domain/version.ts` were aligned to `20.73.72.4`; `package.json` remains npm SemVer `20.73.72+4`. This is release metadata only, not a save-schema migration.

## Test status

- The package test aggregate now lists **109 individual test scripts**. Each script has been run individually at least once during this engineering pass, including the previously slow `test:v255c-payroll-integration`; each completed with PASS.
- After the most recent technique/UI adjustments, the directly affected groups were re-run: V385 technique potential/runtime/mastery, V336 NPC practice, V335 technique runtime/combat, V340 NPC book study, V338 NPC insight, V360 spirit progression, V371 faction UI, V384 ability-service store API, V213, V215 and V239 dual-mode preservation. They passed.
- The serial `npm test` aggregate has been attempted but exceeded the execution environment's 300-second limit around `test:v255c-payroll-integration`. That test passed when run individually. Aggregate completion is therefore **not certified**.
- Targeted strict TypeScript builds used by V335/V336/V340/V385 pass. A full `npm run typecheck` remains blocked by missing `vite/client` type definitions in the environment.
- `npm run build` remains blocked because Vite is not installed. The earlier dependency-install attempt was blocked by DNS `EAI_AGAIN registry.npmjs.org`; the R1 archive has no npm lockfile.
- Browser UI E2E, Windows E2E, real browser IndexedDB, real old-save migration, long-span cruise equivalence/stress and full world-autonomy soak tests have not been certified.

## Open preparatory gates

- Complete and test the production dual-scene numerical settlement path without altering the existing dual-mode dispatch or scene flow.
- Finish the remaining preparatory requirements in the stage expansion document: technique/profession libraries and editors, female-only constraints across all entry points, faction application/employment boundaries, region hierarchy, interview completion, long-span cruise determinism, and archive/readback compatibility.
- Complete full application typecheck/build and browser/Windows runtime verification when dependencies and target environments are available.
- Re-audit all changed files against the R1 baseline and preserve all original gameplay flows before making a release branch.

## Release status

This is an **in-progress preparatory candidate**, not a V20.72.0 build and not a player-ready release. No claim of “bug-free” or full runtime certification is made. The phase remains `V20.72.0阶段前的预备工程`; do not advance the game version to V20.72.0 until every preparatory requirement is complete and verified.
