# PRE-V20.72.0 Preparatory Engineering — Stage Release Acceptance

> **历史冻结候选验收声明（2027-01-01）：** 本文件只记录 artifact `18346225894` / workflow run `53003913026` 对应的冻结候选（source `a5bd44879be467be25ecdf91e20d69b201fad806b712b432cc66a679b0ca9adf`）在原 PRE-01—PRE-12 范围内的历史验收。此后用户报告的问题已在独立 remediation 分支重新审查；本文件不构成该 remediation 分支的最终验收或无已知缺陷证明。当前问题与候选状态请查阅 `docs/engineering/PRE_V20_72_FINAL_REMEDIATION_ISSUE_REGISTER_2027-01-01.md`。

- Roadmap stage: **V20.72.0 阶段前的预备工程**
- Package version: `20.73.72+4` (package metadata only; not the Roadmap stage identifier)
- Source baseline: immutable R1 archive SHA-256 `ca012c5fc0012f5bcd605c119699377d1f90e8642aa2f7ff5ac2fc7e6130ee31`
- Development branch: `feature/pre-01-02-technique-progression`
- Production/test code checkpoint: `eedef9a6f095046c749f9655e8084777bf8a7da408e7d6fe481b8c98c518d3e4` (production logic remains unchanged in this final audit); final source package commit is recorded in its `BUILD_REPORT.md`.
- Full PRE CI: [Run #1520](https://github.com/stevenxxxx1234/LCSE-VN-game/actions/runs/52857442253) — SUCCESS, 196/196 steps, zero failures.
- Historical Browser/IndexedDB: [Run #87](https://github.com/stevenxxxx1234/LCSE-VN-game/actions/runs/52858634690) — SUCCESS, 16 functional steps.
- Final Linux Chromium/IndexedDB + production preview: [Run #53002171891](https://github.com/stevenxxxx1234/LCSE-VN-game/actions/runs/53002171891) — SUCCESS, 21/21 steps; production dist smoke, actual UI start and ordinary story-turn progression, world-time advance, archive readback, IndexedDB recovery and SaveBundle round-trip.
- Final Windows 2022 Chromium: [Run #53002171972](https://github.com/stevenxxxx1234/LCSE-VN-game/actions/runs/53002171972) — SUCCESS, 17/17 steps; TypeScript, Vite build, production dist smoke, real UI story-turn progression, IndexedDB recovery and SaveBundle round-trip.
- Historical initial production build: [Run #52981314373](https://github.com/stevenxxxx1234/LCSE-VN-game/actions/runs/52981314373), artifact ID `18337070519`.
- Final production build and candidate bundle: latest successful [release-build workflow](https://github.com/stevenxxxx1234/LCSE-VN-game/actions/workflows/prestage-release-build.yml). The exact source commit, artifact ID, size and digests are recorded in the uploaded artifact's `BUILD_REPORT.md`, `BUNDLE_SHA256SUMS.txt` and `DIST_SHA256SUMS.txt`; these manifests must be downloaded and independently verified at handoff.

## 1. Change log

This stage closes the previously partial V20.72 pre-stage requirements without advancing the Roadmap to V20.72.0.

- PRE-01—03: technique taxonomy/templates/effect matrix, potential/runtime/mastery progression, canonical technique library/editing/import/versioning/generation gates, and initial protagonist bootstrap.
- PRE-04—05: preserved and closed the existing dual-cultivation interaction path and female-only item/ability restrictions.
- PRE-06—08: separated admission/profession identity, territory/member/employment layers, cohort graph/persistence, and multi-level organization parent/control/equity relations.
- PRE-09—10: closed profession/qualification/course/book/tool/facility-blueprint prerequisites, player interview rounds/strategy/quote acceptance, and the authoritative C-layer hire boundary.
- PRE-11—12: closed 360/3,600-day production WorldTick cruise evidence, NPC work/study/insight/practice/social integration, append-only archive, SaveBundle import/export, interruption recovery and pre-import backup restoration.
- No production game code was changed by the final audit/packaging commits; changes add browser tests, production-preview smoke validation, CI wiring, and synchronized project truth/acceptance records.

## 1.1 Final playability audit

The added browser test `tests/browser/prestage-story-playable-e2e.mjs` exercises the real SetupScreen rather than calling the service directly. It verifies template generation, world initialization, opening scene, a player-selected ordinary story action, second scene display, one-hour world-time advance, worldVersion change, StoryArchive commit/readback, and stable idle state. It passed on Linux Chromium and Windows 2022 Chromium. The separate production-preview smoke test verifies the built `dist` app starts and renders the world-creation UI with no failed same-origin assets or uncaught browser errors.

The production code comparison from the prior code checkpoint to the final source package shows no modifications in the production game modules. This is a regression-audit addition, not a rewrite of dual-mode, character, relationship, world-time, or save mechanisms.

## 2. Roadmap crosswalk

The single authoritative item register is [PRE live source crosswalk](../engineering/PRE_V20_72_PREPARATORY_CROSSWALK_LIVE_2026-12-26.md). All 12 units are marked CLOSED within their explicit PRE scope:

| Unit | Status | Evidence |
|---|---|---|
| PRE-01 | CLOSED | V389–V410/V507/V510/V550/V551; Full PRE #1520; Browser #87 |
| PRE-02 | CLOSED | V335/V387/V551; Full PRE #1520; Browser #87 calibration |
| PRE-03 | CLOSED | V390–V410/V507/V510/V550; Browser #87 opening-world bootstrap |
| PRE-04 | CLOSED | V496–V504/V536–V542; production Chromium dialog/dispatch/settlement/archive readback |
| PRE-05 | CLOSED | V411/V525-01/V526-01; structural and lifecycle gates |
| PRE-06 | CLOSED | V412/V527; admission/profession separation and legacy SaveBundle |
| PRE-07 | CLOSED (base graph) | V413–V445/V533–V535; A/B/C identities and cohort persistence |
| PRE-08 | CLOSED (structural governance graph) | V430/V431/V502/V506/V508/V509/V547; Browser #87 organization overview; controlMode + controllers + equity + roleAssignments. Election/term/rotation/voting runtime remains V20.77. |
| PRE-09 | CLOSED (catalog/resource prerequisites) | V467–V495/V511–V532/RES-01–08; AI proposal/validation/explicit activation gates; demand-driven automatic world generation remains V20.72. |
| PRE-10 | CLOSED (interview/hire prerequisites) | V446–V466/V530-04/V540; Browser #87 salary acceptance |
| PRE-11 | CLOSED (cruise acceptance) | V500/V501/V503/V529-01–06/V539; 360/3,600-day run and Browser #87 recovery |
| PRE-12 | CLOSED (archive foundation) | V370/V372/V374/V375/V378–V383/V545/V548/V549/B01/B02 |

## 3. Feature inventory

| Feature | State | Authority / implementation boundary |
|---|---|---|
| Technique definitions/templates | IMPLEMENTED + TESTED | One canonical WorldStore definition library; Character references definition ID/version |
| Technique progression | IMPLEMENTED + TESTED | Versioned V2 rules; potential/runtime/mastery separate |
| Dual-cultivation scene | CLOSED + RUNTIME_VERIFIED | Existing dialog/action/settlement/transaction/archive flow |
| Female-only item/ability access | CLOSED + INTEGRATION_TESTED | Shared domain rules enforced at Store/ECS/SaveBundle/Undo/service/UI gates |
| A/B/C identity layers | CLOSED + INTEGRATION_TESTED | Territory identity, membership and profession employment remain distinct |
| Cohort graph | CLOSED (PRE base graph) | MemberCohort/UnitTemplate/UnitCohort, snapshot, SaveBundle/Undo and WorldStore validation |
| Organization hierarchy | CLOSED + RUNTIME_VERIFIED | Parent/control/equity relations separate; read-only overview |
| Profession/qualification/resource catalogs | CLOSED (PRE prerequisite scope) | Canonical definitions, job profiles, course/credential/book/tool/facility blueprints |
| Player interview and hire prerequisite | CLOSED + INTEGRATION_TESTED | Interview workflow and C-layer hire service; accepted salary is not itself a hire |
| Long-span NPC/WorldTick cruise | CLOSED + PRODUCTION_TESTED (test environment) | Existing concrete services orchestrated through cruise; generic WorldTick executor is not universal |
| Story archive/SaveBundle | CLOSED + RUNTIME_VERIFIED | Append-only Generation/Cursor, chunking, import/export, tamper rejection, backup restore |
| NPC six-category cognition / Timeline UI | NOT IN THIS STAGE | V20.73 scope |
| World Runtime / WorldEvolutionEngine full nine-responsibility loop | NOT IN THIS STAGE | V20.72 scope |
| Spatial graph / travel | NOT IN THIS STAGE | V20.74–V20.76 scope |
| Military operations | NOT IN THIS STAGE | V20.77 scope |
| Full market/production economy | NOT IN THIS STAGE | V20.78 scope |

## 4. Domain authority matrix

| Domain fact | Single authority | Non-authoritative projections / boundaries |
|---|---|---|
| Character identity/profile | CharacterStore and identity/migration rules | Character cards/UI/AI candidate text |
| Relationships/affinity | RelationEdge + existing transactional relationship writer | Story/Erotic mode-specific UI projections; no split SSOT |
| Technique definition | WorldStore canonical technique library | Character learned-technique references and faction snapshot references |
| Technique runtime/mastery | Character ability/progression state via authoritative services | Template/AI proposal is not an applied runtime fact |
| Female-only eligibility | Shared female-only domain rules enforced by authoritative item/ability paths | UI hiding is supplementary, not authority |
| Membership/territory/employment | A/B/C domain ledgers and authoritative faction/profession services | Roster panels are read models |
| Organization hierarchy/control/equity | Faction organization graph and existing save service | Overview panel is read-only |
| Profession/qualification/course/resource | Versioned world catalogs and credential/resource binding services | AI-generated definitions remain proposed until validated/imported |
| NPC work/study/insight/practice/social | Existing action/ability/profession services under WorldTick/TurnTransaction orchestration | Generic WorldTick executor registry currently only includes `world.signal.publish` |
| Scene history | StoryArchive Generation/Cursor repository | UI timeline/window and NPC memory summaries are projections |
| LCSE execution | Existing `services/lcse/kernel.ts` operation-specific governance; `profession.hire` production slice | `DomainOperationKernel` remains Shadow-only |

## 5. Data migration and save compatibility report

Verified protections include:
- Legacy technique profiles retain their prior values; V410 grants 超然境 only at the character capability ceiling.
- Technique library and immutable definition snapshots survive SaveBundle import/export and faction snapshots (V409/V510).
- Female-only equipment structural invariants reject forbidden non-female slots while preserving legacy omission semantics (V525/V526).
- A/B/C identity and cohort graph references are validated in initial faction snapshots, SaveBundle, historical TurnSnapshot and Undo restore (V506/V508/V509/V533/V534).
- Profession catalog snapshots, qualification/course/resource references, book/tool bindings and legacy omission/unbound states are validated (V519–V532/RES-01–08).
- StoryArchive Generation/Cursor and embedded SaveBundle archive survive interrupted-turn recovery, chunked export/import and pre-import backup restore (V370/V372/V374/V375/V378–V383/V545/V548/V549/B01/B02).
- Browser Run #87 reports SaveBundle schema version 30, embedded archive mode, 3,600 scenes and 225 chunks; tampered archive rejected; pre-import backup restored at gameTime 48/cursor 3600/final scene.

Not claimed: Windows native packaging, arbitrary third-party legacy save corpus certification, or full V20.73 memory migration (not part of PRE).

## 6. Test report

- Full PRE workflow [#1520](https://github.com/stevenxxxx1234/LCSE-VN-game/actions/runs/52857442253): 196/196 steps completed; zero failed; full TypeScript check and all PRE regression gates passed.
- PRE-11: V529-01 one-year/ten-year real WorldTick cruise passed; 360/3,600 days; V529-02–06 NPC work attendance, book study, insight, practice and social integration passed.
- V545 self-contained compile/test passed in Full PRE #1520 and Browser #87.
- Browser workflow [#87](https://github.com/stevenxxxx1234/LCSE-VN-game/actions/runs/52858634690): 16 functional Chromium/IndexedDB steps passed, including V537/V542 dual-cultivation, V540 salary acceptance, V547 organization overview, V539 interruption recovery, V550 opening-world bootstrap, B01/B02 archive recovery.
- V551 calibration: 12-rank mastery times at enlightenment 1/6/12 were 648/432/309 hours at one-hour action; accepted V2 coefficients unchanged.
- Historical failed runs #1494/#1495/#1519/#1500 were diagnosed and superseded by #1520; they are not current acceptance blockers.

## 7. Replay, recovery and regression report

- V500/V501/V503 cruise planning, sequential execution, fail-stop and transaction rollback gates passed.
- V529 long-span production cruise recorded time advancement, NPC work receipts, book study, practice, insight, social encounters and annual/decade summaries.
- V539 Chromium/IndexedDB interruption test restored world time, Tick state, GameStore and archive cursor after interrupted transaction.
- B01 interrupted-turn recovery removed the uncommitted archive segment and retained the committed segment.
- B02/V548/V549 verified embedded archive export/import, tamper rejection and restoration of the pre-import backup.
- V537/V542 preserved the existing dual-cultivation dialog, mode dispatch, authoritative settlement and archive readback.
- V525/V526 preserve female-only structural and interaction boundaries.
- Full PRE #1520 includes existing global content policy, dual-mode, relationship SSOT, technique, NPC, profession, organization and persistence regression gates.

## 8. Windows compatibility report

- Workflow: [Windows compatibility Run #52982408105](https://github.com/stevenxxxx1234/LCSE-VN-game/actions/runs/52982408105), commit `dcf0aba5bd406de87e7da3dcfa59948939da0626e57f5485fc517adaea547559`, SUCCESS.
- Environment: Windows Server 2022 / `windows-2022`, Node.js 22, Chromium 140.0.7339.16 via Playwright 1.55.0.
- Passed: full TypeScript check; Vite production build; V545/V550/V551/V543/V537/V540/V541 preflight; Chromium startup + IndexedDB interrupted-turn recovery; opening-world technique bootstrap; SaveBundle export/import and archive recovery.
- Browser diagnostics: 3,600 scenes/225 chunks; tampered archive rejected; pre-import backup restored at gameTime=48/cursor=3600/final scene; initial protagonist technique definition source=world and runtime tier=1/potential=4/proficiency=0.
- This verifies the current browser application and IndexedDB workflows on Windows; it does not claim a native Windows desktop installer or Godot/UE5 client.
- The first Windows workflow attempt #52982376838 stopped at a misspelled V543 npm script alias; the alias was corrected in the workflow commit and the corrected run #52982408105 passed all steps. This was CI configuration, not a production code/test failure.

## 8. Build report

- Environment: GitHub Actions Ubuntu 24.04; Node.js 22; Vite 5.4.21.
- Commands: `npm install --no-audit --no-fund --package-lock=false`; `npm run typecheck`; `npm run build`.
- Final build workflow [#52984664016](https://github.com/stevenxxxx1234/LCSE-VN-game/actions/runs/52984664016): typecheck PASS; Vite production build PASS; reproducible source/dist bundle assembly PASS; artifact upload PASS.
- Build source SHA: `802a49efedb7fc30a281d90df9a48b902d624e52d1adf679b8ff4ca28b7acef1`.
- Build output: `dist/index.html` 0.62 kB; CSS 52.84 kB; primary JS chunk 3,153.02 kB (gzip 889.14 kB); Vite emitted non-fatal chunk-size warnings.
- Final artifact: ID `18337637128`, 5,411,087 bytes, digest `sha256:727cf364a7a5e33f00434b7868fc43f74e9ebdc8f016e94bd4062a5bd7cba54d`, expires 2027-03-31.
- Artifact contents: production `dist/`, `source.zip`, `BUILD_REPORT.md`, `DIST_SHA256SUMS.txt`, `BUNDLE_SHA256SUMS.txt`.
- `BUILD_REPORT.md` records Full PRE #1520, Browser #87, Windows #52982408105 and the immutable R1 archive SHA-256.

## 9. Baseline hash and source delta

- Immutable R1 source archive SHA-256: `ca012c5fc0012f5bcd605c119699377d1f90e8642aa2f7ff5ac2fc7e6130ee31`.
- R2/R3 are comparison-only and were never applied as whole-package replacements.
- Production/test checkpoint: `eedef9a6f095046c749f9655e8084777bf8a7da408e7d6fe481b8c98c518d3e4`.
- PRE closeout commits after the production/test checkpoint are documentation and CI build packaging; no new game-domain behavior was introduced in the closeout.
- Exact final branch HEAD and source ZIP SHA-256 must match the latest release-build artifact and be recorded here.

## 10. Recovery instructions

1. Fetch the current `feature/pre-01-02-technique-progression` branch from GitHub; verify its HEAD and repository `pushed_at` through the API before continuing.
2. Do not reset to stale status-doc SHAs or merge the divergent `main` branch.
3. Install Node.js 22 dependencies with `npm install --no-audit --no-fund --package-lock=false`.
4. Run `npm run typecheck` and `npm run build`.
5. Re-run Full PRE workflow and Browser/IndexedDB workflow when production code changes; documentation-only changes do not reopen PRE units.
6. Start V20.72.0 only after the PRE stage is RELEASE_ACCEPTED. Preserve all closed-unit IDs; reopen only for a demonstrated regression.

## 11. Release acceptance

**RELEASE_ACCEPTED**

**Final state: PRE-V20.72.0 preparatory stage RELEASE_ACCEPTED.**

- Final production build workflow: [Run #52984664016](https://github.com/stevenxxxx1234/LCSE-VN-game/actions/runs/52984664016) — SUCCESS; source SHA `802a49efedb7fc30a281d90df9a48b902d624e52d1adf679b8ff4ca28b7acef1`.
- Final candidate artifact: [PRE-V20.72.0-preparatory-release-candidate](https://github.com/stevenxxxx1234/LCSE-VN-game/actions/runs/52984664016/artifacts/18337637128), artifact ID `18337637128`, size 5,411,087 bytes, SHA-256 digest `727cf364a7a5e33f00434b7868fc43f74e9ebdc8f016e94bd4062a5bd7cba54d`, expires 2027-03-31.
- Artifact contains production `dist/`, `source.zip`, `BUILD_REPORT.md`, `DIST_SHA256SUMS.txt` and `BUNDLE_SHA256SUMS.txt`.
- Full PRE CI #1520, Browser/IndexedDB #87, Windows 2022 Chromium/IndexedDB #52982408105 and final Linux production build #52984664016 all succeeded.
- The final build report records PRE CI #1520, Browser #87, Windows #52982408105 and R1 baseline SHA-256.
- The release report and roadmap/crosswalk/status indexes are updated in the branch. The release branch is frozen separately; no merge into divergent `main` is performed.
- Frozen release reference: `release/pre-v20.72.0-preparatory`; its final branch HEAD is verified by GitHub API at delivery. GitHub compare from build source SHA `66021d7d...` to the release reference shows only documentation changes after the tested build source, with no production/game code changes; the artifact's tested production code therefore matches the frozen release branch.

**Scope boundary:** this delivery completes only the V20.72.0 preparatory stage. It does not claim V20.72.0 NPC Employment/World Runtime/WorldEvolutionEngine, V20.73 memory/timeline, V20.74–76 spatial/travel, V20.77 military governance, V20.78 economy, V20.79 population/social or V20.80 ecology/resource systems are complete. Windows browser compatibility is verified; a native Windows desktop installer and Godot/UE5 clients are not part of this artifact. The production JS chunk is ~3.15 MB (gzip ~889 KB), a documented non-blocking optimization item.

**V20.72.0 has not been started.**
