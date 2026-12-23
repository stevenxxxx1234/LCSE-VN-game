# R1 test coverage audit — 2026-12-23

## Scope and baseline

- Source archive: `VN-Simulator-V20.73.72.4-R1-Root-Cause-Fixes-Candidate.zip`
- SHA-256: `ca012c5fc0012f5bcd605c119699377d1f90e8642aa2f7ff5ac2fc7e6130ee31`
- npm package version: `20.73.72+4`
- app-visible `VERSION` and `APP_VERSION`: `20.73.72.1`
- Local verification tree in the current session: `/mnt/data/r1-source`; not yet imported to GitHub.

## Coverage inventory

- `package.json` contains **187** scripts beginning with `test:`.
- The `npm test` aggregate references **107** of them.
- **80** additional scripts are not referenced by the aggregate.
- All 187 scripts were executed individually, in their respective ordered groups, against the recovered R1 tree. They passed after the test-only guard corrections listed below.
- A single `npm test` process exceeded the 300-second tool limit; it is not marked as a completed aggregate PASS. Individual execution covers every one of the 107 aggregate entries plus all 80 omitted entries.
- `npm run typecheck` is blocked by unavailable `vite/client` type definitions. `npm run build` is blocked because the Vite executable is not installed. The local test environment used the installed global TypeScript through an environment-only symlink for V365; no package dependency or production source was changed.
- This is source/test-script verification, not browser E2E, IndexedDB browser testing, Windows packaging/startup, performance, or long-horizon world simulation acceptance.

## The 80 scripts omitted from `npm test`

### Save, persistence, identity and structure
`v257-save-manifest-migration`, `v258-save-manager`, `v259-atomic-save-replacement`, `v260-atomic-abort-wait`, `v261-indexeddb-adapter-contract`, `v262-restore-persistence-barrier`, `v263-identity-contract-immutability`, `v264-identity-authority-source-audit`, `v266-structure-contract-snapshot`, `v267-identity-evidence-provenance`, `v268-character-lifecycle-provenance`, `v269-character-lifecycle-journal-evidence`, `v271-identity-contract-readiness`, `v272-identity-pid-contract-drafts`, `v273-structure-profile-completeness`.

### Relationship authority, lifecycle and transaction boundaries
`v274-relationship-authority-matrix`, `v275-relationship-migration-dry-run`, `v276-relationship-journal-evidence`, `v277-relationship-endpoint-identity-audit`, `v278-relationship-field-authority`, `v279-relationship-conflict-adjudication`, `v280-relationship-lifecycle-authority`, `v281-relationship-cardinality-readiness`, `v282-relationship-world-identity-readiness`, `v283-relationship-presentation`, `v284-relationship-lifecycle-compatibility`, `v285-relationship-presentation-roundtrip`, `v286-relationship-purge-edge-preservation`, `v287-relationship-runtime-affinity-delta`, `v288-relationship-candidate-batching`, `v289-relationship-evidence-classification`, `v290-relationship-evidence-scope`, `v291-relationship-pair-readback`, `v292-relationship-pair-parent-atomicity`, `v293-relationship-pair-preconditions`, `v294-relationship-event-rollback-semantics`, `v295-relationship-reader-contracts`, `v296-transaction-rename-boundaries`.

### LCSE structure, Goal/Event/Transition and operation-kernel contracts
`v297-goal-contract-four-elements`, `v298-event-task-lifecycle`, `v299-transition-specification`, `v300-universal-lcse-architecture`, `v301-lcse-game-integration-boundaries`, `v302-structural-computation`, `v303-think-graph-nmind`, `v304-think-graph-proof-replay-bridge`, `v309-domain-operation-contract`, `v310-cross-domain-readiness`, `v311-persisted-provenance-production-wrapper-positive`, `v312-unified-domain-operation-kernel`, `v313-numeric-rules-unification`, `v314-persisted-provenance-wrapper-negative`.

### Item/ability/combat/economy and market
`v315-item-ability-commit-revalidation`, `v316-combat-snapshot-readback`, `v317-combat-ability-executor`, `v318-combat-ability-round`, `v319-combat-ability-ui`, `v320-combat-session-lifecycle`, `v321-combat-session-pair-consistency`, `v322-combat-encounter-identity`, `v323-combat-encounter-policy`, `v324-combat-policy-defaults`, `v325-combat-sparring-closure`, `v326-combat-disposition-rules`, `v327-currency-transfer`, `v328-economy-settlement`, `v329-asset-trading`, `v330-profession-termination`, `v331-market-authority-readiness`.

### NPC, social, WorldTick, work and technique
`v332-character-profile-timeline`, `v333-npc-profile-behavior`, `v334-worldtick-runtime`, `v335-technique-runtime`, `v344-npc-work-attendance-execution`, `v345-npc-work-attendance-transaction`, `v346-npc-schedule-location-authority`, `v352-no-food-no-stamina-policy`, `v353-npc-social-encounter`, `v354-faction-payroll-readback`, `v384-ability-service-store-api`.

## Test-only source-guard corrections

These deltas change tests/guards only, not production runtime behavior:

- **V4**: correct the V20.12 positive fixture to non-animal textile craft; update the candidate's protected type-hash expectation for the v3 additive type extension; correct the V20.20 package/app version crosswalk guard.
- **V5**: V20.28 save-import guard checks `validateSaveBundle` before `commitStoryArchiveActivation`, the actual atomic archive commit boundary.
- **V6**: V20.45 launcher guard accepts the separate SemVer build-metadata axis.
- **V7**: V20.49 guard accepts valid SemVer build metadata and checks the package core against `VERSION`.
- **V8**: V306/V308 fake IndexedDB adapters expect current `vn_simulator_persist_v10`; v9 is only the legacy source.
- **V9**: V257/V262 guards check the real archive-activation commit and `acquireSaveBarrier` ordering.
- **V10**: V280 recognizes the current direct `continue` exclusion for narrative affinity/relationship fields; V296 verifies the current IndexedDB-authoritative/localStorage-mirror semantics.
- **V11**: V311/V314 current-wrapper fake IndexedDB adapters expect v10.

The earlier v1–v3 candidate production patch remains a separate selective root-fix chain (NPC insight, faction course re-study/readback, dual-scene scope resolver, and global content-policy closure). The 187-script run described here is against the recovered R1 baseline with compatible test-only corrections; it is **not** evidence that the v1–v3 production candidate has passed all 187 scripts.

## Acceptance boundary

- No PRE-01 through PRE-12 stage is accepted by this audit.
- No V20.72.0 stage is accepted by this audit.
- No claim of a bug-free, browser-runnable or release-ready game is made.
- Next: import the exact R1 source tree into `source/r1-v20.73.72.4`, apply v1–v11 in a clean candidate worktree, run all 187 tests on the actual candidate, then complete the missing PRE-01 technique taxonomy/templates and numeric registry before advancing.
