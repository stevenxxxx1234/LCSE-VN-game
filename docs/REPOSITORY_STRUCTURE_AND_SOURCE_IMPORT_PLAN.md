# LCSE-VN-game repository organization and source-import plan

## 1. Repository mission

This repository is the long-lived engineering home for VN Simulator. The simulation core must remain independent of any rendering engine. The authoritative game world is governed by domain rules, identity/relationship contracts, deterministic transitions, transactions, events, readback and save recovery. Browser, Godot and later UE5 are presentation clients over the same Command / Query / Event / Readback / Save interface.

The repository must track one coherent project, not a sequence of unrelated code edits. Every code change must trace to a numbered requirement in the authoritative V20.72–V20.80 stage document or one of the LCSE architecture documents.

## 2. Branch policy

- main: only accepted, reproducible release source. Do not merge a candidate or documentation-only branch into main as though it were a game release.
- work/pre-v20.72.0-preparatory-r1: current recovery/engineering branch. It currently contains project governance documents and compressed patch artifacts, not the complete application source tree.
- baseline/r1-v20.73.72.4: intended immutable source-baseline tag after the exact R1 source tree is imported and verified. Do not create this tag against a docs-only tree.
- candidate/pre-XX: isolated candidates for one PRE item or one clearly bounded root-fix group. Never mix unrelated UI, world-domain and persistence migrations in one candidate.
- release/v20.72.0, release/v20.73.0 ... release/v20.80.0: create only after the corresponding stage's acceptance gates pass.

R2 and R3 are comparison evidence only. They are not accepted source baselines and must never replace R1 wholesale.

## 3. Source layout after import

Preserve the R1 root layout initially to minimize churn and protect existing imports:

- components/: browser presentation only.
- domain/: pure schemas, validation, deterministic rules, identity and transition contracts.
- services/: orchestration and adapters; authoritative mutation paths must be explicit.
- stores/: existing authoritative client-side stores and persistence projections.
- tests/: domain, integration, replay, source guards and migration tests.
- scripts/: build, audit, migration and packaging tools.
- docs/: specifications, architecture, requirement traceability, audits and release evidence.

Do not move everything under a new src/ folder merely for style. A broad directory migration would create noisy import changes and increase regression risk without adding simulation capability.

## 4. Documentation structure

- docs/ROADMAP_V20_72_0_TO_V20_80_0.md: ordered stage plan and per-stage acceptance.
- docs/MASTER_REQUIREMENT_TRACEABILITY.md: canonical requirement-to-code/test/status matrix.
- docs/CURRENT_ENGINEERING_STATUS.md: latest reconciled status; append dated checkpoints and explicitly supersede stale snapshots.
- docs/architecture/: engine-independent simulation core, LCSE layers, domain boundaries, persistence and client adapters.
- docs/engineering/audits/: source-to-consumer maps, baseline comparison and root-cause investigations.
- docs/engineering/patches/: reproducible, baseline-hash-bound candidate patches only; every patch needs a manifest and test report.
- docs/releases/: accepted release manifests, archive hashes, migration notes, runtime evidence and rollback instructions.

Do not treat a project status document, a code audit, a Git commit, or a package version as independently authoritative. Reconcile them against the actual tree, the baseline hash, the requirement matrix and test evidence.

## 5. Exact R1 source import procedure

The current GitHub tree has no package.json, application components, domain, services, stores or tests. It is therefore not yet a buildable game repository. The R1 source archive has been recovered locally and verified:

- archive: VN-Simulator-V20.73.72.4-R1-Root-Cause-Fixes-Candidate.zip
- SHA-256: ca012c5fc0012f5bcd605c119699377d1f90e8642aa2f7ff5ac2fc7e6130ee31
- package.json version: 20.73.72+4
- VERSION file: 20.73.72.1
- no lockfile

Import steps:
1. Preserve the archive and its SHA as immutable evidence.
2. Import the full R1 source tree as one source commit, preserving paths and file bytes; do not cherry-pick selected files into a fabricated partial source tree.
3. Generate a source manifest containing every path, byte size and SHA-256.
4. Verify the imported tree against the archive manifest, excluding only explicitly identified non-source packaging artifacts with documented reason.
5. Create the immutable baseline tag only after tree equivalence is proven.
6. Reconcile package version metadata, lockfile and dependency installation in a separate reviewed baseline-reproducibility task; do not silently change game version.
7. Apply the candidate patchset in a separate commit and replay its tests against the imported tree.
8. Keep main untouched until the first accepted release.

The current GitHub connector can create commits and text/binary blobs, but this workflow does not expose a direct bulk upload from the local container. Until a complete source import is possible, patch artifacts and governance records are explicitly labelled as such; they are not represented as committed game source.

## 6. Engineering workflow for every requirement

1. Recover the current source and requirement context; verify branch, HEAD, source hash and local modifications.
2. Read the relevant stage requirement from its original document, then map all source writers, readers, validators, projections, UI entry points, transactions, persistence and tests.
3. Separate intended behavior from accidental legacy behavior. Preserve deliberate existing rules unless the requirement explicitly changes them.
4. Write the contract first: schema, identity, preconditions, authority, event, readback, migration and rollback.
5. Implement the smallest additive change at the correct domain boundary. Avoid a second source of truth, duplicate rule engine, prompt-based authority or UI-only validation.
6. Add unit tests, integration tests, old-save fixtures, stale-task tests, idempotency/replay tests and protected-regression tests.
7. Run the relevant aggregate test subset, typecheck, build and browser/runtime checks. Report blockers honestly.
8. Produce a candidate patch and evidence manifest. Only a release branch with full required evidence may be labelled RELEASE_ACCEPTED.

Required status vocabulary:
DESIGNED → IMPLEMENTED → UNIT_TESTED → INTEGRATION_TESTED → REPLAY_TESTED → RUNTIME_VERIFIED → RELEASE_ACCEPTED.
A test passing does not imply browser, Windows, production or long-horizon runtime verification.

## 7. Protected invariants

- The two interaction modes remain separate entry/scene-flow types over the same Character identity, relationship authority and world state. Do not split character or relationship stores.
- Do not change existing scene dispatch, interaction shortcuts, narrative entry points or relationship progression unless a specific numbered requirement demands it and a complete call-path analysis proves the change.
- The global content policy applies to all AI and persisted world content, not just visible story text. The explicit hard bans remain immutable across NPCs, scenes, locations, organizations, professions, techniques, items, equipment, events, memories and generated world structures.
- Dual-cultivation markers and female-only classifications remain distinct: a female-exclusive non-dual ability is not a dual ability; every dual ability is female-NPC-only and scene-bound, never combat/solo-passive.
- Character identity, relationship type/value/history and social ties remain one authoritative model.
- Existing deterministic game rules remain authoritative; LLM output is a candidate, never a direct state mutation.
- Save recovery, IndexedDB compatibility, story archive generations/cursors, transaction rollback and idempotency are protected.
- No animals/animal-derived materials, animal farming, food/cooking/chef economy, hunger/mandatory eating, fatigue/energy recovery, or other expressly prohibited content systems may be introduced.
- Godot and UE5 clients may render and present the simulation but must not become owners of game rules, world time, economy, NPC autonomy or authoritative saves.

## 8. Stage ordering

Follow the original roadmap in order:
- PRE-01 to PRE-12 must be completed before V20.72.
- V20.72 NPC society/organization and profession behavior.
- V20.73 NPC knowledge, memory and life timeline.
- V20.74 map/spatial foundation.
- V20.75 strategic map and regional simulation.
- V20.76 travel, transport and local exploration.
- V20.77 factions, territory, military and governance.
- V20.78 market, industry, production and supply chains.
- V20.79 population, occupations, education and social structure.
- V20.80 world ecology and resource cycles.

Map work must be more detailed than a visual location tree: MapProfile, MapNode, MapEdge, spatial graph, territory rights, discovery/visibility, TravelContract, route validation, local exploration topology, seed/profile/version reproducibility, and WorldClock integration are separate requirements.

## 9. Current project state

- The active GitHub branch is a governance/documentation branch with compressed patch artifacts; it does not yet contain the full R1 game source tree.
- R1 is the recovered source baseline; R2/R3 remain comparison packages.
- The selective R1 patchset is a candidate, not a released game version.
- PRE-01 through PRE-12 remain NOT_ACCEPTED. No V20.72.0 stage has begun.
- GitHub Issues are disabled for this repository; the requirement traceability matrix and dated status checkpoints are the temporary project ledger.


### GitHub-native import handoff

A controlled workflow is now available at .github/workflows/import-r1-source.yml:
1. Upload the exact R1 ZIP to incoming/ and commit that upload to work/pre-v20.72.0-preparatory-r1.
2. The workflow triggers automatically on the incoming/*.zip push; manual dispatch is also configured where available.
3. The workflow verifies the exact SHA, imports the archive, verifies every manifest entry, runs git diff --check, removes the temporary ZIP from the resulting source-branch tree and pushes a dedicated source/r1-v20.73.72.4 branch.
4. main and the active governance branch remain untouched. The uploaded ZIP remains in the work-branch upload commit history; it is not present in the source branch's final tree.

The incoming/README.md file contains the exact expected archive name and SHA. The workflow does not install dependencies or mark the baseline as build-verified; that remains a separate task after import.
