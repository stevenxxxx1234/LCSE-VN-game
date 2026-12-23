# R1 source recovery checkpoint — 2026-12-23

## Scope

This is a source-recovery and baseline-verification checkpoint. It does not claim a new game version, a PRE item implementation, or release acceptance.

## GitHub repository reality

At the start of this checkpoint the working ref resolved to commit
adc5f5cafb3a4cc5c38f6734f9f23eb5401cc3a6e1521a7424340cbce05d7ae0.

The recursive Git tree at that commit contained exactly 26 entries:
- LICENSE and README;
- project governance, roadmap, architecture, requirement traceability, engineering audit and review documents;
- two candidate patch-record files.

It did not contain package.json, App.tsx, components/, domain/, services/, stores/, tests/, Vite config or the game source tree. The branch is currently a project-governance repository, not a checkout/buildable game repository. main remains the initial LICENSE commit and was not modified.

This distinction is material: source code cannot be edited in GitHub merely by updating the project documents. The complete source archive must first be imported as source files or a separately downloadable baseline artifact. The current connector workflow does not expose a bulk upload from the local container into GitHub, so this checkpoint does not pretend the import has happened.

## Recovered source baseline

The user-designated R1 archive was re-materialized from Library and verified:

- File: VN-Simulator-V20.73.72.4-R1-Root-Cause-Fixes-Candidate.zip
- SHA-256: ca012c5fc0012f5bcd605c119699377d1f90e8642aa2f7ff5ac2fc7e6130ee31
- ZIP: 1,271 entries = 1,250 files + 21 directories; 8,096,925 uncompressed bytes.
- ZIP CRC/integrity test: passed.
- Two malformed/overlong non-source .bat entry names could not be safely extracted and were not executed.
- 1,248 ordinary files extracted into a clean local audit copy.
- R1 remains the only source baseline. R2/R3 remain comparison-only packages.

Version metadata discrepancy is preserved, not silently fixed:
- archive label: V20.73.72.4;
- package.json: 20.73.72+4;
- VERSION: 20.73.72.1;
- no package lockfile is present.

## PRE-02 source reality check

A fresh search of the recovered R1 code found no technique fields or rules named:
- potentialTier;
- progressionModelVersion;
- masteryRealm on AbilityRecord;
- creditedUseCount;
- TECHNIQUE_PROGRESSION_RULESET_V2.

The only masteryRealm occurrences found are the separate battle-skill progression model, not the technique proficiency system.

The actual R1 AbilityRecord still stores generic tier, subTier, currentEP, proficiency, uses, and effectProfile. normalizeAbilityList hydrates legacy skill rows; toAbilityRecord still maps a book's bookTier into attained tier; validateAbilityLearning uses ability.tier for the enlightenment gate and (when required) cultivation gate; addTrainingProficiency advances proficiency and tier with the existing one-point-per-hour progression and cultivation-tier cap. The earlier source-to-consumer contract remains a design/audit document, not evidence that the V2 code exists.

The previous chat's statements that V2 potential/runtime fields, V2 progression writes, spirit snapshot upgrades, capped effect projection and supernal multipliers had already been implemented cannot be verified in the recovered R1 tree. No such code or the claimed local candidate worktree was present in this session. Those statements are therefore NOT carried forward as implemented work. Reconstructing the missing 59-path candidate from a summary would be unsafe; its exact patch is still unavailable.

## Fresh R1 baseline test run

Environment:
- Node v22.16.0;
- npm 10.9.2;
- global TypeScript 5.8.3;
- project requests TypeScript ~5.6.3 and Vite 5.4.11;
- no node_modules or lockfile; npm dependency installation timed out.

Results on the clean R1 extraction:

| Script | Result |
|---|---|
| test:v213-domain | FAIL — existing assertion at tests/v213-domain.test.mjs:88 omits the existing 元素能量防御 category; actual source catalog returns it. This is a baseline test/fixture mismatch, not a change introduced by this checkpoint. |
| test:v235-global-content-policy | PASS |
| test:v236-single-relationship | PASS |
| test:v238-relationship-semantics | PASS |
| test:v239-dual-mode-preservation | PASS |
| test:v335-technique-runtime | PASS |
| test:v336-npc-practice | PASS |
| test:v337-npc-practice-worldtick | PASS |
| test:v338-npc-insight-rules | PASS |
| test:v339-npc-insight-worldtick | PASS |
| test:v340-npc-book-study-rules | PASS |
| test:v341-npc-learning-transaction-integration | PASS |
| test:v342-npc-book-study-worldtick | PASS |
| test:v360-spirit-progression | PASS |
| test:v371-faction-membership-confirmation-ui | PASS |
| test:v384-ability-service-store-api | PASS |

This is a targeted baseline, not the complete 184-script suite.

Project gates:
- npm run typecheck: FAIL, TS2688 missing vite/client types because dependencies are absent.
- npm run build: FAIL, vite: not found.
- npm install --ignore-scripts --no-audit --no-fund: timed out in the available environment.
- Browser UI, IndexedDB browser persistence, Windows startup/package, full migration, long-horizon WorldTick soak and production AI-provider tests are not verified.

## Engineering decision

1. Do not claim PRE-02 is implemented based on the prior chat narrative. Its R1 implementation is not present.
2. Do not start V20.72.0 while PRE-01..PRE-12 remain unaccepted.
3. Recover/import the exact R1 source tree into the GitHub working branch before claiming GitHub code development. Preserve the original archive hash and create a source-tree manifest.
4. Re-establish a reproducible dependency lock and baseline build/test environment before production code edits.
5. Continue the PRE work in dependency order, starting with PRE-01 taxonomy/effect-mode contract and PRE-02 rank/progression only after the full source-to-consumer migration map is verified.
6. Keep dual-mode dispatch, the shared Character/relationship authority, existing interaction entries and explicit content prohibitions unchanged. Any dual-scene numerical work must be proven to have a real production caller and authoritative settlement/readback before being considered implemented.

Status after this checkpoint: SOURCE RECOVERED LOCALLY / GITHUB SOURCE IMPORT BLOCKED / PRE-V20.72.0 / NO RELEASE ACCEPTED.
