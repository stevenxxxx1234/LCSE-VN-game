# R1 Selective Root-Fix Review — 2026-12-23

Status: **LOCAL PATCH CANDIDATE / NOT RELEASE ACCEPTED**.

## Frozen source baseline

- Archive: `VN-Simulator-V20.73.72.4-R1-Root-Cause-Fixes-Candidate.zip`
- SHA-256: `ca012c5fc0012f5bcd605c119699377d1f90e8642aa2f7ff5ac2fc7e6130ee31`
- Local baseline commit: `c440cb08899343ad4ddcec01e0c9143727206c75`
- Local candidate HEAD: `d1007488409033a3b7a8c08af8fd0492d669ef27`
- Patch file (available in the current conversation's generated files, not uploaded into GitHub): `R1-Selective-NPC-Insight-Faction-Course-Root-Fixes.patch`
- Patch SHA-256: `03229b87ac962c4babe3eb1757ca5c721cf987e1e58acd476ec74315b02792b2`
- Diff: 9 paths, 199 insertions, 43 deletions.

The patch was reconstructed from a clean R1 extraction and applied in a second clean worktree. Its source must still be brought into the GitHub repository through a separately verified full-tree import process. This document is the review record, not proof that the source patch is already committed to GitHub.

## Selective R2 root-fix content ported

The local candidate ports only domain/service behavior from the R2 comparison package and adds focused safeguards:

1. One canonical NPC insight target equality function:
   - auxiliary methods compare the specific effect kind (legacy missing kind defaults to amplification);
   - killing methods compare damage mode and normalized elemental affinity;
   - candidate selection, contract validation and final NPC write guard use the same equality rule.
2. Player insight:
   - generated names choose the first unused deterministic ordinal;
   - explicit names remain untouched;
   - authoritative store readback checks ID, category, subcategory, source, name and effect kind before success is returned.
3. Female dual-cultivation candidate descriptions explicitly state female-NPC-only and dual-scene-only scope; eligibility is still enforced by the shared deterministic learning validator.
4. Faction enrollment records completed offer IDs independently from the learned ability record. A previously completed course can be studied again after its learned ability was forgotten, without consuming annual study-tier quota twice; ordinary duration, tuition, enrollment and eligibility checks still apply.
5. Faction courses now use shared ability-learning validation before elapsed-time execution and again immediately before the authoritative write. Secret-art faction courses receive the deterministic technique effect profile, with effect-kind values validated against the known union.
6. Two stale R1 taxonomy assertions were corrected in tests only; the production catalog was not changed.

## Excluded to protect reported UI regression

No changes were taken from the R2 UI paths:
- `components/CharacterScreen.tsx`
- `components/FactionScreen.tsx`
- `components/FactionOrganizationEditor.tsx`

No changes were made to:
- `services/actionHandler.ts`, `GameScreen`, the two-mode dispatcher or scene entry/exit;
- relationship stores, relation projection, character identity or relationship values;
- player cruise, combat or scene timeline.

This is intentional because the user reported a blue-screen regression on character selection in the R2 line. The UI changes are not presumed safe merely because isolated domain tests pass.

## Verified tests

All 19 listed scripts passed in the local candidate worktree:

`test:v213-domain`, `test:v215-foundation`, `test:v224-faction-identity`, `test:v231-faction-profile`, `test:v235-global-content-policy`, `test:v239-faction-admission`, `test:v239-dual-mode-preservation`, `test:v335-technique-runtime`, `test:v336-npc-practice`, `test:v337-npc-practice-worldtick`, `test:v338-npc-insight-rules`, `test:v339-npc-insight-worldtick`, `test:v340-npc-book-study-rules`, `test:v341-npc-learning-transaction-integration`, `test:v356-npc-job-search`, `test:v357-npc-job-application`, `test:v371-faction-membership-confirmation-ui`, `test:v384-ability-service-store-api`, `test:v387-npc-insight-faction-root-fixes`.

Patch reproducibility:
- `git apply --check`: PASS on a second R1 baseline worktree.
- `git diff --check`: PASS.
- Re-ran `test:v213-domain`, `test:v338-npc-insight-rules`, `test:v387-npc-insight-faction-root-fixes`, `test:v239-dual-mode-preservation` on the patched second worktree: PASS.
- Transpile/syntax checks for all five changed TypeScript modules: PASS.
- A selected ad-hoc TypeScript check reported 653 diagnostics on both patched and untouched R1 trees; the same six pre-existing implicit-any diagnostics remain in the two service files, with line numbers shifted. No new diagnostic attributable to the added lines was found.

## Remaining release blockers

- `npm run typecheck` remains blocked by the missing `vite/client` type package.
- `npm run build` remains blocked because Vite is not installed.
- R1 has no lockfile; clean dependency installation has not been established.
- Full aggregate test, browser UI, real IndexedDB persistence/migration, Windows startup, long-horizon cruise/WorldTick soak and release replay are not verified.
- The new optional faction enrollment history field still needs a real-browser save round-trip and old-save compatibility test.
- No PRE requirement or stage is marked `RELEASE_ACCEPTED`.

## Next engineering step

Continue on the frozen R1 source line after source-import:
1. close PRE-01 technique mode/rarity/category schema gaps;
2. complete PRE-02 potential/runtime/mastery/spirit rank consumer matrix and migration plan before any rank field change;
3. only then wire the unified library and downstream stage work.
