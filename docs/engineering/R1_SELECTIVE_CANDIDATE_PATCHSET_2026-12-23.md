# R1 selective candidate patchset — 2026-12-23

## GitHub artifact

- Branch: work/pre-v20.72.0-preparatory-r1
- Patch asset: docs/engineering/patches/R1-PRE-V20.72-Selective-Candidate.patch.gz
- Patch commit: 124b6d5e831cc921284911842fd68b1dfba70e55835ab9021cc66057ed0470d4
- Git blob SHA: 67060a6790b6ee93e2ee86d9f5088817cfbaa9cf4db3d3841fcb9ef0ee4ccbb9
- Raw patch SHA-256: d283f209115db430110c706de09ef647c46d7b30080021b6f094ce34d07b1619
- Gzip SHA-256: 880ec272fc33c628fc087b0560d3ac0a586b253a66bf9b7ddf582463c520417e
- Raw size: 48,492 bytes; compressed size: 13,967 bytes.
- Base archive: VN-Simulator-V20.73.72.4-R1-Root-Cause-Fixes-Candidate.zip
- Base archive SHA-256: ca012c5fc0012f5bcd605c119699377d1f90e8642aa2f7ff5ac2fc7e6130ee31

## What is included

1. **NPC insight root fix (selective R2 port)**
   - One equality function is used for candidate de-duplication and final write guards.
   - Auxiliary methods are compared by effect kind; legacy missing effect kind maps to amplification.
   - Killing methods are compared by damage mode and normalized elemental affinity.
   - Generated names use a deterministic unused ordinal when a same-name method already exists; explicit user names are preserved.
   - Player insight now verifies authoritative Store readback before returning success.
   - Female dual auxiliary/secret descriptions state female-NPC-only restrictions.
2. **Faction course re-study root fix**
   - Completed course offer IDs are stored separately on the enrollment record, so forgetting the learned ability does not erase course history.
   - A previously completed exact offer may be studied again after the ability is forgotten without consuming annual tier quota a second time.
   - Shared ability-learning eligibility is checked before the time-advancing transaction and immediately before the authoritative write.
   - Secret-art faction courses receive the deterministic technique effect profile.
   - World-content sanitization is tested to preserve the completed course history field.
3. **Dual-scene scope isolation**
   - Dual-cultivation bonus is removed from the general additive passive-runtime key set.
   - A bounded scene-only resolver accepts only female-NPC-eligible dual auxiliary/secret-art records, validates effect-profile version/category/gender marker, and caps per-technique and combined values.
   - Dual profiles reject unrelated solo growth, lifespan, combat, defense, mobility and other non-scene effects.
   - No dual-mode dispatcher, scene shortcut, interaction panel, relationship store, character identity, or scene settlement was rewritten.
   - Important remaining gap: the resolver has no verified production settlement caller yet. It is a validated building block, not a completed dual-cultivation settlement. Female dual main-heart authoring is deliberately not enabled by this partial patch; its full book/insight/learning/practice gates must be implemented together.
4. **Global content-policy closure**
   - Adds missing global hard-ban terms for 阴阳, 夺舍, 灵魂, 炼尸, 养蛊, food/cooking/chef/hunger/eating/thirst/fatigue, heavy/repulsive/curiosity content, human transformation/sex change, and the deprecated road term.
   - The prompt explicitly preserves the allowed non-animal soda/alcohol/fruit as ordinary items with no numerical effects.
   - Visible CharacterScreen copy changes only the old road label to 街道; no UI flow was changed.
5. **Baseline test fixture correction**
   - V213 taxonomy expectations are updated to match categories already present in R1 source, including 元素能量防御 and the complete secret-art subcategory list. Production catalog behavior is not changed.

## Applying to the exact R1 archive

1. Extract the exact R1 archive and verify its SHA-256 against the value above.
2. Download the patch asset from this GitHub branch.
3. Decompress the gzip file to a UTF-8 .patch file.
4. From the extracted R1 root, run:
   - git apply --check R1-PRE-V20.72-Selective-Candidate.patch
   - git apply R1-PRE-V20.72-Selective-Candidate.patch

Python decompression example on Windows or Linux:
python -c "import gzip; open('R1-PRE-V20.72-Selective-Candidate.patch','wb').write(gzip.open('R1-PRE-V20.72-Selective-Candidate.patch.gz','rb').read())"

The patch is intentionally based on the exact R1 archive, not R2/R3. Do not apply it to R2 or R3. The patch is stored as a compressed GitHub artifact because the repository currently has no imported source tree.

## Verification on two clean R1 extractions

- All four patch components passed patch --dry-run against a clean R1 extraction.
- The patchset was applied to a second clean R1 extraction.
- 17 focused scripts passed: V213, V235, V236, V238, V239 dual-mode preservation, V335–V342, V360, V371, V384, V385.
- 14 protected regression scripts passed: V239 UI regressions, V232 character policy, V247 world policy, V254 identity contract, V254 identity drift audit, V363 startup recovery, V364 startup single-flight, V367 character Store round-trip, V369 save backward compatibility, V370 archive startup snapshot, V372 archive transaction integration, V381 startup authority isolation, V382 legacy IDB archive compatibility, V383 persistent storage legacy object runtime.
- Six changed TypeScript modules passed TypeScript transpile/syntax diagnostics. Domain test scripts also type-compiled their declared dependency sets.
- The V372 script first reported missing local TypeScript package; after linking the already-installed global TypeScript package into the isolated test worktree (environment-only, not a source change), it passed.
- The candidate's 31 focused/protected test scripts passed. This is not the full 188-script npm test aggregate.
- Full npm typecheck remains blocked by missing vite/client types; production build remains blocked because Vite is not installed. Dependency install timed out. No browser UI, IndexedDB browser, Windows package/startup, or long-horizon runtime verification is claimed.

## Release status

**CANDIDATE PATCHSET ONLY — NOT RELEASE_ACCEPTED.**

PRE-01 through PRE-12 remain open. The patch does not complete PRE-01 taxonomy/templates, PRE-02 potential/runtime/mastery migration, PRE-03 unified technique library, or PRE-04 dual-scene transaction settlement. The GitHub repository still needs the complete R1 source-tree import before it can be treated as a buildable source repository.


## Revision 2 incremental delta — 2026-12-23

The first patch asset remains the R1-to-candidate base patch. The following incremental patch is applied **after** that first asset:

- Asset: docs/engineering/patches/R1-PRE-V20.72-Selective-Candidate-v2-delta.patch.gz
- Commit: a93e18b4f88180d3b9d7d16462a6fc0ef5f8e1e03197a3d57c978cc838de6c06
- Git blob SHA: eb8bdceb1d479da13d085c2efeb525163230f95b4630f7343f9d1c1e7db4e8e4
- Raw delta SHA-256: b77fce18ee90dbe257c00ccdfce2e8b19ce54b273b07aec54e73489a9622fb92
- Gzip delta SHA-256: 87c7fd01ab3f66d8f9819905c79b56c1e40b296995ad7eab02fe5074ca781260
- Raw delta size: 15,068 bytes; gzip size: 4,511 bytes.

The delta adds:
1. Exact target-identity readback for player and NPC insight writes, including effect-kind, killing damage mode and elemental affinity; this prevents a stale same-ID record from being accepted as the newly created target.
2. Faction course final transaction readback of the learned ability/source, completed-offer history, annual quota, character/faction currency and both ledger entries. A failed readback throws within the world transaction rather than returning success.
3. Type-safe effect-kind resolution for faction course-generated technique profiles.
4. Legacy save hydration rewrites only the deprecated location label 道路 to 街道 before applying the global ban, preserving the rest of the historical sentence instead of deleting it.
5. Regression/source guards for the above readback and migration boundaries.

Apply order: decompress and apply the first R1 patch asset, then decompress and apply this v2 delta. Both are based on the exact R1 archive hash listed above. The delta was replayed against the v1-patched R1 worktree and the resulting 15 changed source/test/config files matched the final candidate byte-for-byte.

Final candidate verification after the delta:
- The same 17 focused and 14 protected regression scripts (31 distinct scripts) passed on the final candidate.
- Seven changed TypeScript modules passed transpile diagnostics.
- A selected strict TypeScript check of abilityService and factionAcademyService produced the same 653 pre-existing diagnostics as untouched R1; no new diagnostic keys were introduced by this candidate.
- Full npm typecheck still stops at missing vite/client types; Vite build still stops because Vite is not installed. Full 188-script npm test, browser, Windows and production runtime checks remain outstanding.


## Revision 3 incremental delta — elemental-energy defense root fix

Applied after the v1 base patch and v2 readback delta:

- Asset: docs/engineering/patches/R1-PRE-V20.72-Selective-Candidate-v3-energy-defense.patch.gz
- Commit: 9422708e77f5bc1d7ab77d23754f5152f71e81e22c447d776c916b21b4f15e74
- Git blob SHA: 438ff6b0ad6ddc23acb7d1e6ee2383c6b793ad80673ac2bbd27dbec4534ea7a3
- Raw patch SHA-256: 22bc861604e7d0df68e3da1e2372f33bb42ece8f0a2ad1bc8215cadf03b12d63
- Gzip SHA-256: 984e49e2953247df52c72077b966396d6390614b900244ad32254f3f3de053a1
- Raw size: 23,183 bytes; gzip size: 5,569 bytes; five files changed.

Root cause: R1's 元素能量防御 profile wrote its value into externalDefenseBonusBps, which the stat projector applied to physical external defense. The combat resolver had no separate energy-resistance field and used internal resistance for both energy and mental damage.

The delta adds an additive elementalDefenseBonusBps channel and TECHNIQUE_EFFECT_SCHEMA_VERSION=2, while leaving TECHNIQUE_RULESET_V1 coefficients unchanged. CombatStats gains optional baseEnergyDamageReduction/totalEnergyDamageReduction; absent explicit energy defense, the energy baseline equals the previous internal resistance. combatCalculator uses the energy-specific value for ENERGY damage and retains old fallback for legacy CombatStats. Legacy V1 elemental-defense profiles are mapped from externalDefenseBonusBps into the energy channel without rewriting the saved profile. General amplification does not gain a new energy-defense bonus.

Verification:
- Applied the delta to a clean v2-patched R1 replay; the five changed files matched the final candidate byte-for-byte.
- test:v335-technique-runtime and test:v239-dual-mode-preservation passed on the clean replay.
- On the final candidate, test:v336, v337, v338, v339, v340, v341, v342, v360, v239-faction-admission and v385 all passed after the energy-defense change, in addition to v335.
- Ten changed TypeScript files passed transpile diagnostics; the selected strict service diagnostic set remained identical to untouched R1 (653 pre-existing diagnostics, zero new diagnostic keys).

This is one PRE-01 category/consumer correction, not completion of the full category/mode/template system. Full npm test, typecheck, build and browser/Windows runtime remain outstanding.


## Revision 4 incremental delta — aggregate-test fixture and version-axis corrections

Applied after v1 base + v2 readback + v3 elemental-defense deltas:

- Asset: docs/engineering/patches/R1-PRE-V20.72-Selective-Candidate-v4-test-and-version-delta.patch.gz
- Commit: 2bb16dd8093de8abb9f7b8e133ad148d9d9a0525ead92e77bdfa642eb9305e09
- Git blob SHA: 4fb2229859697991677cf87e66de568439b0c31e0b2d445052aa7332bad5d746
- Raw patch SHA-256: 414a206c6ba3811ecd8ebb8946b96375bb809e6b91605e32336b80d25d204aa9
- Gzip SHA-256: 97e19f2159ab462e21a4e1fac8e88c531279e003c51b5a2ab33fc77ed054c0ed
- Raw size: 8,458 bytes; gzip size: 3,501 bytes; five files changed.

Changes:
1. Replaces the prohibited cooking positive fixture with a non-animal textile profession; production content rules are unchanged.
2. Adds an explicit, narrowly scoped V20.73.72.4-R1 approved hash exception for the two optional CombatStats energy-resistance fields in types.ts.
3. Updates the protected-file hash assertion for that same additive type change.
4. Corrects the V20.20 source-audit version invariant: VERSION must equal APP_VERSION; package SemVer base must match the first three game-version components; numeric package build metadata is tracked separately.
5. Adds an errata note to the older baseline audit explaining the later R1 archive's distinct package/app version crosswalk.

Replay evidence:
- Applied to a clean v3-patched R1 tree; all five files matched the final candidate byte-for-byte.
- test:v212-domain, test:v216-source-audit, test:v217-contracts and test:v220-p1-write-boundary all passed on the replay.
- These corrections do not alter production runtime behavior, version files or save schema.


## Revision 5 incremental delta — save-import source guard aligned to transaction boundary

Applied after v1–v4:

- Asset: docs/engineering/patches/R1-PRE-V20.72-Selective-Candidate-v5-save-preflight-guard.patch.gz
- Commit: f030164d0d3a0131f4bc4674c30d0908b906c834caf47b54e385e8db76e0bd64
- Git blob SHA: 2e555ef4c408b42682441d579e66519ee100c44df9bcf328896c7d87df772731
- Raw patch SHA-256: 939bbdb080c40420cced8a7f4a2483e2eded733f9a78c7dade153c17db7b30c4
- Gzip SHA-256: 63777691642a34f76e00ec78bbf76acfa11f01e27da420b9322ca8157976035b
- Raw size: 901 bytes; gzip size: 492 bytes; one test file changed.

The R1 source guard incorrectly searched for idbWriteManyAtomic(writes) inside importFullSave, although the actual authoritative write is encapsulated by commitStoryArchiveActivation. The production path already performs validateSaveBundle(parsed) before commitStoryArchiveActivation(activation, ..., writes). The guard now checks that actual boundary. No production source was changed.

Evidence: the stale guard failed on untouched R1 and the final candidate; after correction, test:v228-p1a-save-preflight passed on the final candidate and on a clean v4 replay with v5 applied.


## Final candidate changed-path manifest (R1 baseline → v1–v5)

The complete final source diff contains 34 paths:

**Production/domain and runtime (12):**
- `types.ts`
- `domain/npcInsightRules.ts`
- `domain/v213ModelExtensions.ts`
- `domain/techniqueRules.ts`
- `domain/numericCalculationRules.ts`
- `domain/factionAcademyRules.ts`
- `domain/worldContentPolicy.ts`
- `services/abilityService.ts`
- `services/factionAcademyService.ts`
- `services/combatCalculator.ts`
- `components/CharacterScreen.tsx` — terminology label only; no panel structure, selection or interaction changes
- `package.json` — test-script registration only; no dependency or package-version change

**Tests and evidence (21):**
- `tests/v212-domain.test.mjs`
- `tests/v213-domain.test.mjs`
- `tests/v216-source-audit.test.mjs`
- `tests/v217-mode-dialog.test.mjs`
- `tests/v220-p1-write-boundary.test.mjs`
- `tests/v228-save-preflight-source-guards.test.mjs`
- `tests/v235-global-world-content-policy.test.mjs`
- `tests/v242-launcher-and-initialization.test.mjs`
- `tests/v249-target-video-template-regression.test.mjs`
- `tests/v306-persisted-provenance-resolver.test.mjs`
- `tests/v308-profession-hire-runtime-isolation.test.mjs`
- `tests/v257-save-manager-source-guards.test.mjs`
- `tests/v262-restore-persistence-barrier.test.mjs`
- `tests/v280-relationship-lifecycle-authority-source-guards.test.mjs`
- `tests/v296-transaction-rename-boundary-source-guards.test.mjs`
- `tests/v311-persisted-provenance-production-wrapper-positive.test.mjs`
- `tests/v314-persisted-provenance-wrapper-negative.test.mjs`
- `tests/v239-faction-admission.test.mjs`
- `tests/v335-technique-runtime.test.mjs`
- `tests/v338-npc-insight-rules.test.mjs`
- `tests/v385-technique-insight-faction-regressions.test.mjs`

**Historical audit note (1):**
- `V20.73.72.1-BASELINE-AUDIT.md` — adds an R1 version-axis errata; does not rewrite prior historical findings.

No relationship store/projection, mode dispatcher, actionHandler, scene routing, combat UI, startup recovery implementation or save schema version was changed.


## Revision 6 incremental delta — launcher test version-axis correction

Applied after v1–v5:

- Asset: docs/engineering/patches/R1-PRE-V20.72-Selective-Candidate-v6-version-guard.patch.gz
- Commit: 8b714ff6c0988fa378e17419398c8ec06098376bd8b264a83d270324b925deed
- Git blob SHA: a00f8eca74f0e69c748041bc7b8a24e18f2da67454302cc59ecf30c6f0eb27d9
- Raw patch SHA-256: 8bed2cec11266b6a71c307f306ba2765a16bd0a25a993b0c6f98819eadd353c8
- Gzip SHA-256: 8fc81357a721354f04d257f113df7801c98680d9150191486d0ffbb5468b1e31
- Raw size: 1,237 bytes; gzip size: 603 bytes; one test file changed.

The V20.45 launcher test repeated the stale assertion that package.json version must equal the four-part VERSION string. The untouched R1 baseline fails that assertion too. The test now uses the same crosswalk invariant as V20.20: package SemVer base matches the first three game-version components; numeric build metadata remains separate; APP_VERSION still matches VERSION.

Evidence: test:v242-launcher passed on the final candidate and on a clean v5 replay with v6 applied. No production launcher or version file changed.


## Revision 7 incremental delta — V20.49 SemVer build-metadata guard

Applied after v1–v6:

- Asset: docs/engineering/patches/R1-PRE-V20.72-Selective-Candidate-v7-v249-version-guard.patch.gz
- Git commit: cf845229dcf994f84de67783628f289a7f0287e65fe8f58439162dd1935835c7
- Git blob SHA: 66f381d3d36a1580020081988a2830e8302b690eb40614ace79d5aeb0e2d80c7
- Raw patch SHA-256: 2ef6a9cf5925e728e076511c081c857dc82100d7e998d3bf819ba4efc501d6ae
- Gzip SHA-256: 06c501d35d84733e34839109c9fc677c54cbda37a49b6d7730b7a4488a9607c3
- Raw size: 1,222 bytes; gzip size: 706 bytes; one test file changed.

Root cause: the V20.49 source regression test required package.json.version to match a three-component string, which rejects the valid SemVer build metadata used by the exact R1 archive (20.73.72+4). The corrected guard accepts SemVer prerelease/build metadata, checks the package core against the first three components of VERSION, and checks APP_VERSION against VERSION. It does not modify package.json, VERSION, APP_VERSION or production runtime code.

Evidence: test:v249-regression failed on untouched R1 only at the stale version regex; after the test-only delta, test:v249-regression passed. The exact R1 archive remains the source baseline.


## Revision 8 incremental delta — current IndexedDB v10 test fixtures

Applied after v1–v7:

- Asset: docs/engineering/patches/R1-PRE-V20.72-Selective-Candidate-v8-persisted-db-test-guards.patch.gz
- Git commit: 5f669d7de71d073a74a83f6a9e48dcd4c86f0f621ffbe9590ff13d91b486a999
- Git blob SHA: 8a9025b0562cce1a67acb6df5bfdd2c30db4142164d08a081d1b295135319b3e
- Raw patch SHA-256: 4ca251d3cee9793c164c405bb67da9e80ff13f8e5d09150cc3bb2aa5a8813b73
- Gzip SHA-256: 7ffbe2db5f953c6ac6d0c544e54679ff08a7c27f662c5db190963d993ec4e267
- Raw size: 1,380 bytes; gzip size: 473 bytes; two test files changed.

Root cause: the production persistence authority has migrated to `vn_simulator_persist_v10`, with `vn_simulator_persist_v9` retained only as a legacy import source. Two current-runtime tests still made their fake IndexedDB open callback expect v9. That caused the read-only resolver to return an unresolved read error instead of the intended `LCSE_RUN_NOT_FOUND` verdict.

The test fixtures now expect v10. No production IndexedDB, migration, persistence key or save behavior was changed.

Evidence: `test:v306-persisted-provenance-resolver` and `test:v308-profession-hire-runtime-isolation` failed on untouched R1 at the stale DB-name expectation; both pass after this test-only delta.


## Revision 9 incremental delta — save-restore source guards aligned to the real transaction boundary

Applied after v1–v8:

- Asset: docs/engineering/patches/R1-PRE-V20.72-Selective-Candidate-v9-save-restore-test-guards.patch.gz
- Git commit: 595c85ffd7a1b7b01e6cb213fbe2f360b75252d3d9f92724b22ac99f528eac4e
- Git blob SHA: 79a9487755c39706c62390717b4fa8be250b22ffeac8e1ea1b95e12fca91f429
- Raw patch SHA-256: d05d7624b5fe3aa509b0988457e98e997551b91ee7286941f64b985a52394f37
- Gzip SHA-256: e36f8f5894bd3c437592f180f0c76d9b1fabcccd759f405bc85d0830a2f364d2
- Raw size: 4,629 bytes; gzip size: 1,549 bytes; two test files changed.

Root cause and correction:
1. V257 looked for `idbWriteManyAtomic(writes)` inside `restoreLatestPreImportBackup`, although the actual authoritative write is encapsulated by `commitStoryArchiveActivation(activation, archiveExpectedManifestRaw, writes)`. The guard now checks manifest validation before that actual commit boundary.
2. V262 expected an obsolete `assertNoActiveTurnForSave()` call and low-level write. The production restore path now acquires the shared `transactions.acquireSaveBarrier()`, which synchronously rejects reserved/active turns, another save barrier, loading and story cruise before journal/persistence flush. The guard now verifies this exact barrier and the encapsulated archive-activation transaction.

No production save/restore code was modified. Both `test:v257-save-manifest-migration` and `test:v262-restore-persistence-barrier` passed after the test-only correction.


## Revision 10 incremental delta — relationship and persistence source-guard drift

Applied after v1–v9:

- Asset: docs/engineering/patches/R1-PRE-V20.72-Selective-Candidate-v10-relationship-and-persistence-guards.patch.gz
- Git commit: 02a08ddb9a937fe0779eab027b1fb8dc2c505e7514e39326328f57a15f6abe27
- Git blob SHA: 1d9a69945ae29c507049fb5232096e5566c255f9c119d10d67c59949171eddd5
- Raw patch SHA-256: 457de805e3ead65e313ea41082f8816bfbbdef75f3681d66de87b237fb944b93
- Gzip SHA-256: 44a95fccf3f6aba67b5b7723b867fc0965db8f2a468bf9890ab28dff72dd6
- Raw size: 2,535 bytes; gzip size: 1,104 bytes; two test files changed.

Corrections:
1. V280's relationship-authority source guard expected a previous block/comment form for skipping `affinities` and `relationships`. Current `mergeAiCharacterUpdate` uses the equivalent direct `continue` guard; the test now asserts that exact exclusion. No relationship write path changed.
2. V296 expected an obsolete English error string for the IndexedDB/localStorage fallback. The current contract permits only best-effort localStorage mirrors for non-authoritative keys and explicitly refuses to report a mirror-only write as committed; the test now asserts this behavior.

Both `test:v280-relationship-lifecycle-authority` and `test:v296-transaction-rename-boundaries` pass after the test-only correction. No production relationship, turn-transaction or persistence code changed.


## Revision 11 incremental delta — persisted-provenance wrapper v10 database fixtures

Applied after v1–v10:

- Asset: docs/engineering/patches/R1-PRE-V20.72-Selective-Candidate-v11-persisted-provenance-wrapper-guards.patch.gz
- Git commit: dfc46c582d4005bc85e7e3ef012885045d62d0dbdec8355498d8e6b064bdd05a
- Git blob SHA: 365b7487adcb1a088d5169d0c9e373a29ada0f92c4925331d6146009547df791
- Raw patch SHA-256: ac4947822aa84be456f629f9cb27553e8284e7b6ca970411d5ea3d7445108e00
- Gzip SHA-256: 0e38b0111810b05d534d1688185ed3cbe0886fc72fc94bb51bf8060437563841
- Raw size: 1,454 bytes; gzip size: 399 bytes; two test files changed.

V311 and V314 exercise the current production persisted-provenance wrapper and its positive/negative read-only paths. Their fake IndexedDB adapters still asserted the retired v9 database name, causing the wrapper to report an authoritative-read failure. The fixtures now assert current v10. The v9 database remains listed only as a legacy migration source. No production database or migration code changed.

Evidence: `test:v311-persisted-provenance-production-wrapper-positive` and `test:v314-persisted-provenance-wrapper-negative` both pass after this fixture-only correction.
