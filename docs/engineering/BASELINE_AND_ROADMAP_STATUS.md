> **Current repository correction (2026-12-23):** The exact R1 source tree has now been imported and hash-verified on `source/r1-v20.73.72.4`. The root archive ZIPs are on `main`. The development branch still has no accepted gameplay feature candidate; a corrupt base patch artifact blocks replay of the historical candidate chain. See [REPO_REALITY_2026-12-23.md](./REPO_REALITY_2026-12-23.md) for the live ref SHAs and Actions evidence. This does not change the roadmap stage: PRE-01..PRE-12 remain NOT_ACCEPTED.

# VN Simulator — Engineering Baseline & Roadmap Status

## Repository governance

- Repository: `stevenxxxx1234/LCSE-VN-game`
- Protected working line: `work/pre-v20.72.0-preparatory-r1`
- Production/default branch: `main` (read-only for this project workflow unless a separately approved release action is required).
- Current working branch is intentionally isolated from `main`.

## Authoritative source baseline

- Archive: `VN-Simulator-V20.73.72.4-R1-Root-Cause-Fixes-Candidate.zip`
- SHA-256: `ca012c5fc0012f5bcd605c119699377d1f90e8642aa2f7ff5ac2fc7e6130ee31`
- Baseline authority: R1 only.
- R2 and R3 are comparison references only; they must not replace or be wholesale merged into R1.
- The archive checksum and ZIP integrity were verified before inspection.
- The baseline archive is currently retained in the project's source Library. This repository status commit does not claim that the full source tree has already been imported into GitHub.

## Actual roadmap position

The project is currently in **V20.72.0 pre-stage preparatory engineering**. The package's historical numeric version is not evidence that any roadmap stage has been completed.

Required order:

1. Finish the complete pre-V20.72.0 preparatory work in the stage-expansion document.
2. Then enter V20.72.0 and proceed in order through V20.80.0.
3. After the browser world simulation is stable and closed-loop, proceed to the Godot presentation client. The simulation core remains engine-independent; Godot and any later UE5 client must not become authorities for world rules.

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

- Roadmap: pre-V20.72.0 preparatory engineering — audit in progress.
- Code changes: none in this baseline/status commit.
- Main branch: unchanged.
