# VN Simulator V20.72.6 — Root-Cause Fixes & Regression Candidate

## Release identity

- Release: `VN-Simulator-V20.72.6-Root-Cause-Fixes-and-Regression-Candidate.zip`
- Parent baseline: `VN-Simulator-V20.72.5-Four-Root-Fixes-and-Regression-Reaudit-Candidate.zip`
- Parent SHA-256: `b7392ca91f3b5acb87d33669cff4be003e31989da914faac385e1d0ba9201675`
- Save schema: `28` (unchanged)
- Game save contract schema: `30` (unchanged)
- Classification: source regression candidate; not a production-certified browser/Windows build.

## Scope and implementation

### 1. Spirit progression

- Introduces `SPIRIT_PROGRESSION_RULE_VERSION = 2` and an optional per-character version marker. No destructive save migration or save-schema bump.
- New setup characters preserve the spirit rank/EP explicitly selected in the initial-world setup, including a starting value below the aptitude-linked cultivation projection.
- New rule formula:

  `nextSpiritEP = nextCultivationLinkedEP + retainedSpiritOffsetEP + breakthroughBonusEP + authorizedPassiveSpiritGain`

- Cultivation-linked EP remains derived from cultivation EP and spirit aptitude (the existing 0.2–1.0 aptitude factor curve).
- The currently equipped/active dedicated `精神修炼` technique contributes its existing versioned `spiritGrowthBonusBps` only to new cultivation-linked EP gained across a cultivation tier/sub-tier boundary. It does not retroactively multiply prior EP or aptitude reclassification.
- The same authoritative Character-store reconciliation is used for player and NPC characters. Existing passive practice authorization remains tied to an active valid spirit-cultivation technique. Skill-only updates now compare against the same canonical spirit projection that the Character store will commit, avoiding false contract mismatches while legacy characters are reconciled.
- Legacy characters without the v2 marker retain the prior compatibility behavior: positive surplus is retained and under-linked values are reconciled to the linked baseline on authoritative update.

### 2. Scene persistence and startup-save recovery

- The V20.72.3 scene-timeline retention/readback fix is preserved unchanged. Normal story/interaction and cruise commits still record the timeline before appending the story segment; retention eviction is not treated as a persistence failure.
- The authoritative transaction, event journal, IndexedDB core, save manager, snapshot contract, and authoritative mutation modules are byte-identical to V20.72.5.
- Adds an explicit startup recovery path: export a raw, allowlisted IndexedDB/localStorage recovery archive first; then, only after a user confirmation and a checksum re-read proving the archive source has not changed, atomically tombstone allowlisted game-save keys and quarantined journal records.
- API credentials/settings and independent media stores are not cleared. Fail-closed startup behavior is not bypassed. The archive checksum is FNV-1a for accidental-change detection, not a cryptographic signature.
- This is a controlled recovery/reset mechanism, not an automatic repair of an unknown/corrupt historical save. A particular old save cannot be declared recovered without that user's browser data and real IndexedDB validation.

### 3. Initial world character setup

- Retains the V20.72.5 setup controls and mappings: preferences -> `Character.preferences.text`; identity -> `Character.description`; seven elemental affinities; cultivation and spirit rank dropdowns; gender-dependent body-type options.
- The spirit progression v2 rule now preserves the selected initial spirit rank exactly rather than silently uplifting it to the aptitude-linked baseline.

### 4. Geography and faction root integrity

- `Country` remains the actual root node; arbitrary-depth descendants remain represented by `City` rows with stable `parentRegionId`, level and recalculated depth.
- Root-registered factions are included in job-opening discovery, faction initialization/identity reads and writes, faction UI, structure snapshots, identity contracts and drift comparisons.
- Manual faction creation requires an explicit root/descendant registration location; no silent first-city fallback.
- Region subtree reparenting supports same-root branch moves and cross-root moves, with cycle checks and stable IDs. Cross-root moves are blocked when characters still reference the old subtree.
- Child-region rename and subtree deletion are supported; deletion is blocked while faction or character references remain. Root deletion retains faction/character reference guards.
- Organization affiliation registration exposes root and descendant choices, and does not silently preselect the first city when location evidence is ambiguous or absent.
- A faction's map-registration move is intentionally only a registration-location move: it does not rewrite member identities, employment contracts, ownership, diplomacy, treasury or territorial control.

### 5. Narrative five-round incremental repair

- Opening, story/interaction and cruise remain limited to five candidate attempts.
- Existing dual-mode dispatch and dual-mode validation rules are unchanged.
- For global content-policy errors with a stable field path, the repair accepts only a replacement of that exact string leaf; for narrative leaves it additionally retains every previously compliant sentence verbatim. Other structured fields are carried forward from the previous candidate.
- For existing text-validator/dual-mode failures, the repair preserves compliant sentences and structured fields, and rejects structural rewrites or ambiguous patch boundaries rather than accepting a full-scene replacement.
- Exhausting the five candidates fails closed before game-state commit.

### 6. Bulk character policies

- V20.72.5 implementation is retained: select all current filtered results / clear selection; batch enable/disable `禁止死亡` and `主角专属`.
- `主角专属` is restricted to female NPCs; protagonist and male NPCs are skipped. Deceased characters are skipped for prevent-death changes. Writes remain independently submitted; failed IDs stay selected for retry.

## Protected game mechanisms

The following files were verified byte-identical to the V20.72.5 baseline:

- `services/turnTransaction.ts`
- `services/domainEventJournal.ts`
- `services/indexedDbCore.ts`
- `services/saveManager.ts`
- `services/turnSnapshotContract.ts`
- `services/authoritativeMutation.ts`
- `domain/characterTimelineRules.ts`

The dual-mode validator itself was not changed. Existing story/interaction/cruise dispatch routes were not changed. The startup recovery UI only appears on the existing blocked-startup error path.

## Validation boundary

- The 83 test commands composing `npm test` were executed in segmented runs; the monolithic command exceeded the available 300-second execution window, so it is not reported as one uninterrupted pass.
- Additional focused checks and all tests directly covering the new work passed; see `TEST-RESULTS.md`.
- All 20 changed TypeScript/TSX files passed syntax transpilation; repository-wide `tsc --noEmit --noCheck` completed without diagnostics.
- Strict full-project typecheck could not run because `vite/client` type definitions are absent in this environment.
- Vite production build could not run because Vite is not installed in this environment. No dependency installation was attempted.
- No real browser launch, Windows run, real IndexedDB recovery/startup, or full manual gameplay E2E was available. Therefore this package is a source regression candidate, not a production-certified runtime release.
