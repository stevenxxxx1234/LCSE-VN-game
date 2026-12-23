# VN Simulator V20.72.7 — Baseline Audit and Six-Item Root-Cause Closure

## 1. Baseline decision

**Selected source base: V20.72.6 Root-Cause-Fixes-and-Regression-Candidate.** V20.72.5 remains its parent baseline and the comparison reference.

- V20.72.5 archive SHA-256: `b7392ca91f3b5acb87d33669cff4be003e31989da914faac385e1d0ba9201675`
- V20.72.6 archive SHA-256: `29d1a6307161e7f16e619e3bb744637b2f00d014b7e35df403225eb90b37f54c`
- V20.72.5 contained 1,160 source files. V20.72.6 contains 1,166 source files, has every V20.72.5 path, removes zero files, modifies 46 existing files, and adds six files. Both source ZIPs passed CRC verification and had no duplicate paths.
- Therefore the requested V20.72.6 ZIP is **not a truncated or partially extracted package**. It is a complete superset snapshot of V20.72.5 at the file level.
- That does not make every requested behaviour complete: its spirit breakthrough multiplier only applied to cultivation-linked growth at tier/sub-tier change and did not calculate the bonus from the then-current spirit EP. Its faction-template placement also had separate string-matching logic from the shared hierarchy-aware registration rules.
- V20.72.7 is based on the complete V20.72.6 snapshot, not on the divergent alternative V20.72.6 branch. It retains V20.72.6's startup-recovery safeguards and sentence-preserving incremental narrative repair.

## 2. Six-item result

### 1 — Spirit progression: closed in rule V4

The authoritative rule is now:

`spiritEP = aptitudeLinkedSpiritEP(nextCultivationEP, nextSpiritAptitude) + signedProgressionOffset`

The signed offset stores the selected starting spirit EP relative to the aptitude-linked projection. It preserves intentionally lower setup values instead of silently uplifting them. When a valid dedicated spirit-cultivation technique is active, each strictly crossed displayed cultivation stage boundary is processed in order:

1. Add the aptitude-derived spirit increase from the previous cultivation boundary to the current boundary.
2. Read the current spirit EP at that boundary.
3. Add `currentSpiritEP × spiritGrowthBonusBps / 10,000`.
4. Include that bonus in the spirit base used at the next crossed boundary.

All 12 cultivation tiers and four displayed sub-stages are included (48 transition boundaries). Multi-stage catch-up compounds each bonus in sequence. Within-stage cultivation growth receives only the existing aptitude-linked increment. Without an active dedicated spirit method, no breakthrough multiplier is granted. The existing authorized passive spirit-practice gain remains a separate, single additive source and was not removed or rebalanced.

The same Character Store reconciliation path is used for player and NPC character writes. Initial world-template characters now persist the exact selected spirit dropdown value through a signed offset. Existing V20.72.6 records with the v2 rule marker are migrated by reconstructing the signed offset from their current spirit EP and linked baseline; this preserves lower-than-linked values during upgrade. Unmarked legacy records retain the prior compatibility policy. New authoritative writes carry rule marker 4. No destructive migration or save schema bump was introduced.

### 2 — Scene commit and startup-save lock

The V20.72.3 scene-timeline fix carried by V20.72.5/V20.72.6 is retained. The activity timeline is a bounded 240-entry evidence projection; a policy-approved eviction of the new scene row is not treated as proof that the character write failed. A real in-memory readback mismatch still fails closed. The narrative segment remains committed through the existing story-history path. The user's exact historical character record was not available, so the reported ID-specific case was not reproduced against their browser database.

The V20.72.6 recovery screen is retained: it offers a raw allowlisted IndexedDB/localStorage incident archive first, then requires a user confirmation and an archive re-read checksum match before tombstoning game-save keys and quarantined journal records. Settings/API credentials and independent media stores are not cleared; the fail-closed startup path is not bypassed. This is a controlled backup-and-reset recovery, not automatic repair of unknown historical bytes. The archive checksum is FNV-1a and detects ordinary accidental changes; it is not a cryptographic signature.

### A — Initial-world character fields

Retained and rechecked: preferences map to `Character.preferences.text`; identity maps into the character introduction/description; seven elemental affinity fields map to their authoritative affinity stats; cultivation and spirit realms use the same rank dropdown catalogue; body-type choices are gender-filtered and normalized when gender changes. The spirit dropdown now additionally survives the authoritative initial-character sanitization through the signed offset described above.

### B — Region hierarchy and faction registration

The actual highest region remains the `Country` root. Descendants retain stable IDs and `parentRegionId` links at arbitrary depth; depth is recalculated on subtree moves. Root-registered factions stay on the root, and existing root-aware readers/writers, job discovery, identity snapshots and UI are preserved.

Template faction creation now uses the shared `placeTemplateFactionsOnce` resolver rather than a second, weaker substring matcher. It resolves a unique deepest descendant only when all other matched locations are its ancestors; ambiguous sibling/duplicate-name matches fail closed. Generic root descriptions (for example, “南楚国范围内的组织”) resolve to the root. An explicit unknown child path, a mismatched root/child pair, or an ambiguous path is rejected rather than silently assigned to the first city or root. Existing stable-ID branch move, rename and guarded subtree deletion logic remains in place.

### C — Five-round incremental narrative repair

Opening, story/interaction and cruise retain five candidate rounds. Existing dual-mode dispatch and validation remain unchanged. Repair targets an exact string field; for narrative fields it retains previously compliant sentences verbatim and rejects structural or sentence-count-changing rewrites. Existing story, interaction and cruise commit routes were not rewritten. Exhausting attempts continues to fail closed before commit.

### D — Filtered bulk character policies

Retained and regression-checked: select all current filtered results and clear selection; batch enable/disable prevent-death; batch enable/disable protagonist-exclusive. Protagonist-exclusive remains available only for eligible female NPCs; protagonist and male NPCs are not assigned the flag. Deceased characters are excluded from prevent-death changes. This UI and policy implementation was not redesigned.

## 3. Protected mechanisms

The following files are byte-identical to V20.72.5:

- `services/turnTransaction.ts`
- `services/domainEventJournal.ts`
- `services/indexedDbCore.ts`
- `services/saveManager.ts`
- `services/turnSnapshotContract.ts`
- `services/authoritativeMutation.ts`
- `domain/characterTimelineRules.ts`

The following V20.72.6 implementation files are retained byte-for-byte in V20.72.7: `App.tsx`, `services/persistentStorage.ts`, `services/actionHandler.ts`, `services/dualModeValidator.ts`, `components/SetupScreen.tsx`, and `components/CharacterScreen.tsx`. V20.72.7 does not alter the dual-mode validator, the existing game turn/transaction core, save manager, IndexedDB core, event journal, or narrative dispatch flows.

## 4. Validation boundary

The V20.72.7 source candidate passed 43 named npm test commands in the focused/regression groups recorded in `TEST-RESULTS.md`. Changed pure-domain rules were compiled with TypeScript strict checks by their test commands. A repository-wide TS/TSX syntax pass using a temporary no-check config with `types: []` passed.

The normal project `npm run typecheck` is blocked in this runtime because `vite/client` type definitions are not installed. `npm run build` is blocked because the Vite executable is not installed. Real browser startup/gameplay, real IndexedDB recovery, and Windows packaged-runtime E2E were not available. Consequently this is a **fully audited source delivery candidate**, not a production-certified browser/Windows build, and it does not prove repair of the user's specific historical IndexedDB contents.
