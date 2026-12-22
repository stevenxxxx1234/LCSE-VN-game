# Pre-V20.72.0 Preparatory Audit — Test Evidence Addendum

Audit copy: R1 archive with SHA-256 `ca012c5fc0012f5bcd605c119699377d1f90e8642aa2f7ff5ac2fc7e6130ee31`.

This is a test-evidence update, not a release certification. Tests were run against the extracted, unmodified R1 application source, except the specifically identified test-only IndexedDB mock-fixture edits below. No production source module was changed.

## Additional passing test groups

### LCSE core, provenance and numeric rules
- V297–V305: GoalContract shape, EventTask lifecycle, TransitionSpecification, universal LCSE architecture, game integration boundary, structural computation, ThinkGraph/Nmind, proof/replay bridge, profession-hire Shadow adapter.
- V306–V314: persisted provenance resolver, policy registry, profession-hire Shadow runtime isolation, domain-operation contract, 17-domain readiness crosswalk, production provenance wrapper positive/negative paths, unified domain-operation kernel, numeric rules unification.
- V310 specifically confirms that 17 domain areas were inspected in the readiness crosswalk; one operation is shadow-registered and 16 remain explicitly unregistered. This is not evidence of universal production-write integration.
- V312 confirms the unified operation kernel's scope/meta-logic/identity/execution/task checks, four-valued evidence and Shadow-only gate.
- V313 confirms the existing shared numeric rule pack and provenance for EP, aptitude curves, attributes, lifespan, combat, item, charm and book projections. This does not yet establish the complete twelve-tier/five-rarity technique catalogue and category-specific runtime algorithm required by the preparatory roadmap.

### Combat, economy, time, NPC and social organization
- V315–V324: item/ability commit revalidation, combat snapshot/readback, combat ability executor, round/UI/session lifecycle, pair consistency, encounter identity/policy.
- V325–V330: combat sparring closure, disposition rules, currency transfer, economy settlement, asset trading and profession termination.
- V331–V334: market-authority readiness, character profile timeline, NPC profile behavior and WorldTick runtime.
- V335–V346: technique runtime, NPC practice, practice WorldTick, insight rules/WorldTick, owned-book study, learning transaction, book-study WorldTick, employment schedule, attendance execution/transaction and schedule/location authority.
- V352–V361: no-food/no-stamina policy, NPC social encounter, payroll readback, job search/application, faction organization repair, scene timeline retention, spirit progression and V20.72.5 follow-up root fixes.
- V362–V369: incremental text preservation, startup recovery/single-flight, NPC employer review, character runtime extensions, CharacterStore roundtrip, DomainEventJournal hydration and save-bundle backward compatibility.
- V371–V384: faction membership confirmation, transactional story archive, generated-world save/restore, fail-closed archive hydration, archive generations, LCSE L0 authoritative boundary, IndexedDB version isolation, narrative archive ingress, staged archive import/migration, startup authority isolation, legacy IndexedDB object compatibility, persistent-storage legacy object runtime and ability-service StoreApi ordering.

All groups listed above printed their respective PASS result in isolated execution. Some tests use faithful in-memory or deterministic IndexedDB adapters and explicitly are not browser/IndexedDB end-to-end tests.

## Stale IndexedDB test mock root cause and test-only correction

Current R1 persistence implementation defines:
- Current authoritative database: `vn_simulator_persist_v10`.
- Legacy migration source: `vn_simulator_persist_v9`.
- Read-only provenance opens the already existing current database without creating/upgrading it.
- Normal open performs a one-time, non-destructive v9 → v10 copy and preserves the old source.

The following tests still hard-coded their mocked readonly database as v9, inconsistent with the current runtime contract:
- `tests/v306-persisted-provenance-resolver.test.mjs`
- `tests/v308-profession-hire-runtime-isolation.test.mjs`
- `tests/v311-persisted-provenance-production-wrapper-positive.test.mjs`
- `tests/v314-persisted-provenance-wrapper-negative.test.mjs`

In the isolated audit copy only, their single fake `indexedDB.open(name)` expectation was changed from v9 to v10. No production database name, migration code, storage key, or save data was changed. After this correction:
- V306 passed.
- V308 passed (11 isolated Store instances; Zustand API shim).
- V311 passed.
- V314 passed its missing/duplicate Run, tombstone, corrupt/pending Journal, concurrent mutation, unsupported policy, DB-open failure and zero-write assertions.
- V377 passed the v9 → v10 non-destructive one-time migration and version-isolation tests.

Do not “fix” these failures by reverting the production DB to v9; that would contradict the current version-isolation/migration contract.

## Remaining validation limits

- Aggregate `npm test` exceeds this runtime's execution window around V212; the observed issue is execution timeout, not a reported assertion failure. V212 has passed isolated execution.
- Clean dependency installation was blocked by DNS `EAI_AGAIN registry.npmjs.org`; no reproducible lockfile was present in the source archive.
- Consequently full project typecheck, Vite production build, complete aggregate suite, browser UI E2E, Windows E2E, long-horizon cruise stress tests and old-save real-world migration testing are still uncertified.
- The complete R1 source tree is not yet in this GitHub repository. Only engineering records are committed to the isolated working branch. The test-only corrections remain in the local audit copy and are not misrepresented as a GitHub source commit.

## Outstanding preparatory gaps reaffirmed by the test evidence

1. Technique potential/book tier vs runtime mastery tier is still conflated by `AbilityRecord.tier`; spirit practice paths still use cultivation tier in places. Existing V336 proves practice-slot/EP separation, not the required spirit-tier runtime cap.
2. No generic item/ability/profession female-only policy has been evidenced across all authoritative use/equip/consume/learn ingress paths. Dual-cultivation-specific female-NPC guards exist and must be preserved.
3. Current faction hierarchy is explicitly capped at association headquarters + one branch level. The multi-level company/subsidiary/control/equity relationship graph is not implemented.
4. Faction admission, organization membership and employment have partial separation. Territorial citizen/resident identity and non-territorial member tiers need a formal domain model.
5. NPC employer review is implemented as review/invitation/deferred evaluation; it is not the requested seven-round player-controlled interview and final salary negotiation flow.
6. The story archive is comparatively mature; preserve it and focus remaining work on cross-world references, export integrity, rollback and fault-injection verification.

No preparatory feature is declared complete solely because a related low-level test passes. Each requirement needs its own documented behavior, authoritative write path, persistence/readback test, regressions and runtime evidence.
