# VN Simulator — Engineering Baseline & Roadmap Status

## Repository governance

- Repository: `stevenxxxx1234/LCSE-VN-game`
- Immutable source line: `source/r1-v20.73.72.4` (R1 archive import; preserve unchanged).
- Production/default branch: `main` (read-only for this project workflow unless a separately approved release action is required).
- Current development line: `feature/pre-01-02-technique-progression`; latest verified source-code commit at V416 acceptance: `778f450234a292d7f8f9ca5561f0841468c9dc870cbb7e4c9c1d79cf8dccb89c`. The branch is isolated from `main`.

## Authoritative source baseline

- Archive: `VN-Simulator-V20.73.72.4-R1-Root-Cause-Fixes-Candidate.zip`
- SHA-256: `ca012c5fc0012f5bcd605c119699377d1f90e8642aa2f7ff5ac2fc7e6130ee31`
- Baseline authority: R1 only.
- R2 and R3 are comparison references only; they must not replace or be wholesale merged into R1.
- The archive checksum and ZIP integrity were verified before inspection.
- The complete R1 source tree is present on `source/r1-v20.73.72.4`; the feature branch compares as 511 commits ahead / 0 behind that source ref. The old claim that the repository contains documentation only is obsolete.

## Actual roadmap position

The project is currently in **V20.72.0 pre-stage preparatory engineering**. The package's historical numeric version is not evidence that any roadmap stage has been completed.

Required order:

1. Finish the complete pre-V20.72.0 preparatory work in the stage-expansion document.
2. Then enter V20.72.0 and proceed in order through V20.80.0.
3. After the browser world simulation is stable and closed-loop, proceed to the Godot presentation client. The simulation core remains engine-independent; Godot and any later UE5 client must not become authorities for world rules.

## Latest checkpoint (2026-12-24)

- Current working branch: `feature/pre-01-02-technique-progression`.
- Code checkpoint V416: `778f450234a292d7f8f9ca5561f0841468c9dc870cbb7e4c9c1d79cf8dccb89c`.
- The following audit/document commits supersede that code checkpoint without changing production code: `faa373ec6d0ec2bc58e80487001633c00d3dfa4ada72c83daf0adbd9b1c9861d`, `bd980820efc5849cfff60f7501b3b12227a710c29abea53da605c551ecca8404`, `5473fe24d4dc37657cf437c18e599dd6e591f297668cda9fbd35906107b84f09`.
- GitHub Actions run `51585555291` for the V416 code checkpoint passed TypeScript, production build, V387–V416, V371, V305 and existing NPC/two-mode/persistence regression.
- V412 career admission, V413 employment/membership separation, V414 layered identity projections, V415 appointment/member separation, and V416 five-tier membership policy/receipt rules have passed CI as bounded sub-units.
- PRE-07 remains NOT_ACCEPTED: V416 membership policy/records are not yet wired into organization create/edit, application transactions, contribution-source services, or member UI; territorial residents/citizens/nationality remain unmodeled.
- The previous initial R1 audit evidence remains historical; current acceptance evidence and remaining work are detailed in `docs/CURRENT_ENGINEERING_STATUS.md` and `docs/engineering/PRE_V20_72_PRE07_FIVE_TIER_MEMBERSHIP_POLICY_V416.md`.

## Non-negotiable compatibility boundaries

- The two-mode rule is immutable and highest priority. Do not edit, weaken, bypass, or re-interpret its constraints.
- Existing two-mode dispatch and established game workflows are preservation boundaries. Repair demonstrated root causes; do not refactor a working flow merely for architectural neatness.
- Content generation, imports, templates, NPC autonomy, world evolution, and every other content ingress must remain subject to the same global content policy. Disallowed themes must not be introduced through generated characters, items, locations, professions, events, or narrative.
- AI may propose candidates and narratives; domain rules and authoritative commands decide facts.
- Important facts must pass the applicable command, validation, transaction/event, readback, and invariant path.
- New systems must be game-facing, configurable, versioned, testable, and compatible with existing saves and domain rules.

## Initial R1 audit evidence

The following focused test groups passed on the unmodified R1 working copy:

- Global world-content policy and source guards.
- Two-mode dispatch preservation.
- Technique runtime and cultivation/ability integration.
- NPC insight rules.
- NPC job search and job application contracts.
- Faction organization identity/registration repair guards.
- Spirit progression V4.
- Startup recovery safety.
- Faction membership confirmation / voluntary exit invariants.
- Append-only story archive generations.
- LCSE L0 authoritative command boundary.
- Legacy IndexedDB archive-object compatibility.
- Persistent-storage legacy-object runtime compatibility.
- Ability-service Store API callsite ordering.

A full TypeScript check, Vite production build, complete aggregate test suite, and browser/Windows end-to-end validation have **not** yet been certified in this environment. The source archive contains no installed `node_modules` and no detected npm lockfile; dependency reproducibility and clean-install validation are part of the preparatory engineering gate.

## Immediate work sequence

1. Complete the R1 source-to-feature trace for every pre-stage item, recording implementation entry points, authoritative write paths, save compatibility, tests, and any known defects.
2. Freeze the current working baseline and test evidence before functional edits.
3. Implement one bounded pre-stage item at a time; add regression tests before changing established behaviour.
4. Verify build, focused tests, broader regression tests, save migration, and runtime behaviour before calling any slice a deliverable.
5. Keep changes on the working branch and release through reviewed commits; do not push unverified changes to `main`.

## Status

- Roadmap: pre-V20.72.0 preparatory engineering — implementation and acceptance in progress; no PRE item is RELEASE_ACCEPTED yet.
- Production code: V387–V416 candidate line; V416 code CI passed, but PRE-01–PRE-12 release acceptance remains open.
- Main branch: unchanged.


## Superseding checkpoint — 2026-12-25

The current authority is `docs/engineering/CURRENT_PRESTAGE_CHECKPOINT_2026-12-25.md`. This file intentionally preserves the older V416 notes as historical context; do not treat them as the latest branch state.
