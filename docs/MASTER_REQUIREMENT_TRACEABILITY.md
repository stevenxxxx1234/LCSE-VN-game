# Master Requirement Traceability — VN Simulator

This is the master cross-reference between the authoritative stage specification, the project's planned deliverables, current R1 evidence and future acceptance records.

**Authoritative stage source:** `VN Simulator V20.72.0—V20.80.0 阶段详细内容扩展`  
**Current roadmap state:** PRE-V20.72.0 / 前置预备工程  
**Frozen baseline release state:** the original PRE-V20.72.0 preparatory baseline was marked **RELEASE_ACCEPTED** within its historical PRE-01—PRE-12 scope (2026-12-31); V20.72.0 runtime expansion had not started at that baseline checkpoint.

**Remediation qualification (2027-01-01):** subsequent player-reported defects have opened a separate candidate-remediation audit. The frozen baseline acceptance is historical evidence, not a claim that the remediated candidate is bug-free or releasable. See `docs/engineering/PRE_V20_72_FINAL_REMEDIATION_ISSUE_REGISTER_2027-01-01.md` and `docs/engineering/PRE_V20_72_DOCUMENTATION_AUDIT_AND_SCOPE_GAP_ADDENDUM_2027-01-01.md`.

**Frozen R1 version crosswalk:** archive label `V20.73.72.4-R1`; npm package `20.73.72+4`; app-visible `VERSION`/`APP_VERSION` `20.73.72.1`; baseline SHA-256 `ca012c5fc0012f5bcd605c119699377d1f90e8642aa2f7ff5ac2fc7e6130ee31`. These identifiers are tracked separately; see `R1_BASELINE_VERSION_CROSSWALK.md`.

**Current remediation document set (2027-01-01):** the original PRE source section is normalized in `docs/engineering/PRE_V20_72_PREPARATORY_REQUIREMENTS_COMPLETE_EXTRACTION_2027-01-01.md` (PRE-R01–PRE-R15, inherited PRE-G15 lifecycle gate, exact source-page anchors, PRE-01–PRE-12 crosswalk and one canonical unit-ownership map). User-reported defects and out-of-PRE follow-ups are tracked in `docs/engineering/PRE_V20_72_FINAL_REMEDIATION_ISSUE_REGISTER_2027-01-01.md`; audit conflicts and recovery rules are in `docs/engineering/PRE_V20_72_DOCUMENTATION_AUDIT_AND_SCOPE_GAP_ADDENDUM_2027-01-01.md`. The historical PRE acceptance table below describes the frozen baseline only; it must not be used as evidence that the remediation candidate has closed these newly reported issues.

## 1. How this matrix is used

- Every requirement is assigned a stable ID.
- The exact source subsection is retained so the roadmap can be audited against the original document.
- A requirement can be implemented in existing R1 code but is not complete until its required domain path, integration, save behavior, replay and runtime acceptance evidence exist.
- R1 findings, candidate code, and accepted release code are separate evidence classes.
- A phase is not accepted merely because all its headings have code or unit tests. The phase-level release gate in `docs/RELEASE_GATES.md` applies.

## 2. PRE-V20.72.0 requirement crosswalk — current status pointer

Latest acceptance evidence: Full PRE Run #1520 (`52857442253`) passed 196/196 steps; Linux Chromium Run `53002171891` passed 21/21 steps, including production-bundle startup and real UI opening/ordinary-turn progression; Windows 2022 Chromium Run `53002171972` passed 17/17 steps. The latest successful release-build workflow uploads the candidate bundle; exact source commit, artifact ID and hashes are recorded in the artifact's `BUILD_REPORT.md` and checksum manifests. Detailed evidence and explicit scope boundaries are in `docs/releases/PRE_V20_72_PREPARATORY_RELEASE_ACCEPTANCE.md` and `docs/engineering/PRE_V20_72_PRESTAGE_PLAYABILITY_AUDIT_FINAL_2027_01_01.md`.


The detailed implementation crosswalk **`docs/engineering/PRE_V20_72_PREPARATORY_CROSSWALK_LIVE_2026-12-26.md`** is a historical frozen-baseline snapshot and is not the live remediation ledger. Current remediation status is authoritative only in **`docs/engineering/PRE_V20_72_FINAL_REMEDIATION_ISSUE_REGISTER_2027-01-01.md`**; atomic source requirements and U01–U10 ownership are authoritative in **`docs/engineering/PRE_V20_72_PREPARATORY_REQUIREMENTS_COMPLETE_EXTRACTION_2027-01-01.md`**. This master document retains stable source requirement IDs and the historical baseline acceptance boundary.

| Requirement ID | Authoritative source location | Current evidence classification | Remaining acceptance boundary |
|---|---|---|---|
| PRE-01 | “V20.72.0阶段前的预备工程” → “第1）进一步完善功法体系” | **CLOSED（PRE scope）** — V389–V410/V507/V510/V550/V551；Full PRE Run #1520 and Browser Run #87 passed. | No open PRE-01 item. Do not rebuild the canonical technique library or numeric matrix; future tuning requires a new versioned calibration unit. |
| PRE-02 | Same section → “第2）进一步完善功法运行等阶熟练度相关功法数值算法” | **CLOSED（PRE scope）** — V335/V387/V551; full typecheck/regression and calibration passed. | No open PRE-02 item. Potential/runtime/mastery, mental technique caps, overflow, active-use watermark and legacy projection are covered; preserve V2 coefficients unless a new approved balance change is opened. |
| PRE-03 | Same section → “第3）功法库及功法编辑” | **CLOSED（PRE scope）** — V390–V410/V507/V510/V550; Browser #87 real Chromium opening-world bootstrap readback passed. | No open PRE-03 item. One canonical library only; world start produced one `source=world` definition bound to protagonist definitionId/version. |
| PRE-04 | Same section → “第4）双修机制” | **CLOSED** — V496–V504/V536–V542; real Chromium production dialog→dispatch→24h world advance→settlement→archive readback verified. | Reopen only for a demonstrated regression; preserve the existing dual-mode flow. |
| PRE-05 | Same section → “第5）…带女性标识的物品装备及功法…” | **CLOSED** — V411/V525-01/V526-01; lifecycle and authoritative access matrix passed. | Reopen only for a demonstrated regression; do not weaken or duplicate the gate. |
| PRE-06 | Same section → “第6）势力面板的加入准入条件…” | **CLOSED（PRE scope）** — V412/V527; admission vs profession vs C-layer employment and legacy SaveBundle round-trip passed in Full PRE #1520. | No open PRE-06 item. Keep qualification dimensions separate; no third admission authority. |
| PRE-07 | Same section → “第7）申请势力和求职应聘为两个概念…” | **CLOSED（PRE base graph scope）** — V413–V445/V533–V535; cohort materialization, snapshots, SaveBundle/Undo and WorldStore write gates passed. | Military UnitCohort recruitment/training/payroll/equipment/supplies/casualties/war execution remain V20.77, not PRE. |
| PRE-08 | Same section → “第8）有地域归属，分支；但是没有分部势力归属分支” | **CLOSED（PRE structural graph scope）** — V430/V431/V502/V506/V508/V509/V547; Full PRE #1520 and Browser #87 organization overview/readback passed. | Parent/control/equity are separate graphs; structural governance profiles use controlMode + controllerFactionIds + equityHoldings + existing owner/controller/manager/supervisor/executive roleAssignments. Election/term/rotation/voting execution is V20.77 runtime, not this PRE static graph. |
| PRE-09 | Same section → “第9）职业管理及编辑库” | **CLOSED（PRE catalog/resource prerequisite scope）** — V467–V495/V511–V532/RES-01–08; Full PRE #1520 passed. | Canonical definitions, job profiles, qualifications, courses, books, tools, facility blueprints, AI proposals and explicit activation gates are present. Demand-driven world candidate generation and automatic evolution activation belong to V20.72 WorldEvolutionEngine; autonomous tool acquisition/course scheduling and physical facility instances are not PRE. |
| PRE-10 | Same section → “第10）…点击应聘后，弹出应聘面板进入应聘流程” | **CLOSED（PRE interview/hire prerequisite scope）** — V446–V466/V530-04/V540; Full PRE #1520 and Browser #87 salary acceptance boundary passed. | No open PRE-10 prerequisite. Quote acceptance does not equal hire; formal contract remains the single authorized C-layer hire service. Full autonomous employment/payroll/production belongs to V20.72. |
| PRE-11 | Same section → “第11）巡航模式需要具备一个长时间跨度” | **CLOSED（PRE cruise acceptance scope）** — Full PRE #1520 V529-01 passed 360/3,600-day WorldTick cruise and V529-02–06; Browser #87 V539 Chromium/IndexedDB interruption recovery passed. | No open PRE cruise acceptance item. Generic WorldTick executor still has only `world.signal.publish`; do not misrepresent concrete NPC service orchestration as a universal executor. |
| PRE-12 | Same section → “第12）目标数据流” | **CLOSED（PRE archive/persistence acceptance scope）** — V545 Full PRE #1520; Browser #87 B01/B02/V549 and V548 3,600-scene/225-chunk tamper/import recovery passed. | No open PRE archive foundation item. This is not V20.73 six-category memory/virtual cognition or the timeline panel. |

**Historical frozen-baseline verification snapshot (2026-12-31; not remediation status):** GitHub API final recheck: repository `pushed_at=2026-12-31T14:41:28Z`; active branch `feature/pre-01-02-technique-progression`, documentation HEAD at check `6e96f830002dfec0baa168463d31a61dece782127f0733160e58783dd689891b`; frozen release ref `release/pre-v20.72.0-preparatory` (final HEAD is verified by GitHub API at delivery). Latest production/test code checkpoint remains `eedef9a6f095046c749f9655e8084777bf8a7da408e7d6fe481b8c98c518d3e4`; subsequent changes are CI workflows and documentation, not game-domain production code. `package.json.version=20.73.72+4` is package metadata only. Full PRE Run #1520 (`52857442253`) SUCCESS, 196/196 steps, zero failures; full TypeScript, PRE-01—PRE-12 regression and V529-01 360/3,600-day cruise passed. Browser Run #87 (`52858634690`) SUCCESS, 16 functional Chromium/IndexedDB steps; V537/V542 dual-cultivation, V540 salary acceptance, V547 organization overview, V539 recovery, V550 opening bootstrap, B01/B02/V548/V549 archive/tamper/backup restoration passed. Windows Run #52982408105 (`dcf0aba5`) SUCCESS on Windows Server 2022/Node 22/Chromium 140; TypeScript, Vite build, V545/V550/V551/V543/V537/V540/V541 preflight, V539 interruption recovery, V550 opening bootstrap and B02 3,600-scene/225-chunk SaveBundle import/export/tamper rejection/backup restoration passed. Final Linux production build Run #52984664016 SUCCESS on source SHA `802a49efedb7fc30a281d90df9a48b902d624e52d1adf679b8ff4ca28b7acef1`; artifact ID `18337637128`, 5,411,087 bytes, digest `sha256:727cf364a7a5e33f00434b7868fc43f74e9ebdc8f016e94bd4062a5bd7cba54d`. Artifact contains production dist, source ZIP, BUILD_REPORT and SHA-256 manifests. **PRE-01—PRE-12 are CLOSED and the PRE-V20.72.0 preparatory stage is RELEASE_ACCEPTED.** V20.72.0 remains NOT STARTED.

### PRE dependency and protection notes

- PRE-01, PRE-02 and PRE-03 form one technique-domain workstream but remain separate acceptance items: taxonomy/effects, progression/mastery and library/editor are distinct concerns.
- PRE-04 is a protected, existing gameplay flow. Do not replace the UI or mode dispatch. Only add numerical settlement after the whole current participant/skill/time/transaction/readback flow has been mapped.
- PRE-05 is an authoritative domain constraint, not merely a UI hide/show rule.
- PRE-07 and PRE-08 depend on correct relationship/identity semantics. Do not infer citizenship or equity from a generic membership array.
- PRE-10 must reuse the existing authoritative hire/contract pathway after the player-facing interview process passes; narrative text cannot declare an employee.
- PRE-11 and PRE-12 depend on deterministic time, transaction, archive cursor and save recovery.

## 3. V20.72.0—V20.80.0 stage crosswalk

All requirements below are mandatory source anchors. The detailed feature checklists are in `docs/ROADMAP_V20_72_0_TO_V20_80_0.md`. None is accepted until the relevant stage release bundle is complete.

| Roadmap ID | Original source section | Required feature groups | Acceptance state |
|---|---|---|---|
| V20.72 | Third part, §§3.1–3.10 | NPC social/organization behavior; Profession expansion; NPC hiring/employment; work/operations; social behavior; multi-goal runtime; organization operations; basic production template; LCSE application; stage acceptance | NOT_STARTED |
| V20.73 | Fourth part, §§4.1–4.7 | World fact vs NPC knowledge; six memory types/lifecycle; activity timeline; initial profile vs dynamic summary; annual and ten-year summaries; stage acceptance | NOT_STARTED |
| V20.74 | Fifth part, §§5.1–5.6 | Distinct spatial/territory/organization graphs; MapProfile; MapNode/Edge/POI; reproducible generation/extension; stage acceptance | NOT_STARTED |
| V20.75 | Sixth part, §§6.1–6.6 | Strategic map layers; region detail; information visibility; strategic map linked to faction operations; stage acceptance | NOT_STARTED |
| V20.76 | Seventh part, §§7.1–7.9 | Travel Contract; route/time/speed calculation; flight rules; vehicle tiers/qualities and speed constraint; local exploration map; NPC autonomous travel; stage acceptance | NOT_STARTED |
| V20.77 | Eighth part, §§8.1–8.13 | Territory rights; members/personnel/population cohorts; ranks and recruitment; member filtering; military/unit cohorts; war; governance; stage acceptance | NOT_STARTED |
| V20.78 | Ninth part, §§9.1–9.16 | Economic actors; markets; product/batch; raw material provenance; production jobs; alchemy/forging/modern industry; supply/demand/prices; trade/ledger/transport/auction; industry/profession evolution; stage acceptance | NOT_STARTED |
| V20.79 | Tenth part, §§10.1–10.10 | Population; household; labor market; education/qualifications; dynamic professions; social classes/stability; migration; organization governance; stage acceptance | NOT_STARTED |
| V20.80 | Eleventh part, §§11.1–11.9 | ResourceNode; generation/regeneration; extraction; weather/environment; regional capacity; resource/economy coupling; ecological events; stage acceptance | NOT_STARTED |

### Stage section anchors

- V20.72: 3.1 stage goals; 3.2 professions; 3.3 recruitment/employment; 3.4 work and operations; 3.5 social behavior; 3.6 goal management; 3.7 organizations; 3.8 basic production; 3.9 LCSE; 3.10 acceptance.
- V20.73: 4.1 goals; 4.2 fact/knowledge; 4.3 memory lifecycle; 4.4 timeline UI; 4.5 initial and dynamic character profile; 4.6 annual/decade summary; 4.7 acceptance.
- V20.74: 5.1 goals; 5.2 three separate graphs; 5.3 MapProfile; 5.4 map objects; 5.5 generation; 5.6 acceptance.
- V20.75: 6.1 goals; 6.2 layers; 6.3 region detail; 6.4 visibility; 6.5 faction link; 6.6 acceptance.
- V20.76: 7.1 goals; 7.2 Travel Contract; 7.3 speed formula; 7.4 flight/transport; 7.5 agility; 7.6 vehicle speed rule; 7.7 local exploration; 7.8 NPC travel; 7.9 acceptance.
- V20.77: 8.1 goals; 8.2 rights; 8.3 member system; 8.4 population separation; 8.5 position vs rank; 8.6 recruitment; 8.7 filters; 8.8 unit classes; 8.9 military quantity/ranks; 8.10 military filters; 8.11 warfare; 8.12 governance; 8.13 acceptance.
- V20.78: 9.1 goals; 9.2 economic actors; 9.3 markets; 9.4 products; 9.5 raw materials; 9.6 production; 9.7 alchemy; 9.8 forging; 9.9 modern industrial production; 9.10 supply/demand/prices; 9.11 transactions/finance; 9.12 fact-before-narrative execution; 9.13 trade/transport; 9.14 auction/market venues; 9.15 automatic industry/profession expansion; 9.16 acceptance.
- V20.79: 10.1 goals; 10.2 population; 10.3 household; 10.4 labor; 10.5 education/qualifications; 10.6 dynamic professions; 10.7 class/stability; 10.8 migration; 10.9 organization governance; 10.10 acceptance.
- V20.80: 11.1 goals; 11.2 ResourceNode; 11.3 generation/regeneration; 11.4 extraction; 11.5 environment/weather; 11.6 carrying capacity; 11.7 economic coupling; 11.8 ecological events; 11.9 acceptance.

## 4. Cross-stage sections that remain binding

| Original source part | Requirement anchors | Project tracking document |
|---|---|---|
| First part: overall goal and stage relation | §§1.1–1.3 | PROJECT_CHARTER; ROADMAP |
| Second part: unified world runtime | §§2.1–2.6 | ARCHITECTURE_AND_DECISIONS |
| Twelfth part: LCSE application boundaries | §§12.1–12.5 | ARCHITECTURE_AND_DECISIONS; RELEASE_GATES |
| Thirteenth part: engineering order/dependencies | §§13.1–13.4 | ROADMAP; RELEASE_GATES |
| Fourteenth part: common version acceptance | §14 and 14.1 | RELEASE_GATES |
| Fifteenth part: final completion | §§15.1–15.5 | PROJECT_CHARTER; ROADMAP |

## 5. Required evidence record per requirement

For each ID, the implementation record must carry:

- Source section and exact requirement text/reference.
- Current R1 path(s) and code entry/call chain.
- Domain Owner and authoritative command.
- State transition, transaction/event and Readback.
- Save/load and migration impact.
- Required regression tests and replay/fault-injection evidence.
- Runtime evidence (browser/Windows as applicable).
- Status and unresolved risks.
- Commit/patch ID and rollback point.

A single checkbox must never collapse multiple evidence layers. Each requirement may be IMPLEMENTED but not TESTED, TESTED but not RUNTIME_VERIFIED, or runtime-verified while the stage remains unaccepted.


## LCSE integration boundary (source-verified 2026-12-31)

- Global L0 meta-logic is wired to GameCommand; structural computation supports FINITE_CLOSED/LOCAL_OPEN/OPEN_DOMAIN and always preserves `globalCompleteness=false`.
- The existing `services/lcse/kernel.ts` production path has a bounded `profession.hire` vertical slice through RuleProtocol/EvidenceGraph/SIR/independent check/local one-shot Permit, the existing authoritative hire transaction and committed readback.
- The newer `domain/lcse/domainOperationKernel.ts` remains shadow-only; its trusted registry has one `profession.hire` descriptor with `SHADOW_ONLY` and `productionWriteEnabled=false`. It is not the production writer.
- `worldTickRuntime` has only `world.signal.publish` as a generic executor; NPC work/study/insight/practice/social still use concrete actionHandler/abilityService domain paths. Do not claim a universal LCSE/WorldTick executor or global open-world proof.
- Full source boundary and historical-doc caveats are recorded in `docs/LCSE_THEORY_TO_GAME_ENGINEERING.md` section 14. These are cross-cutting architecture constraints, not a new duplicate PRE unit.



## Roadmap boundary after the PRE stage

- **V20.72.0 actual stage:** the per-NPC historical timeline panel under the character portrait is a concrete UI requirement; the PRE-12 StoryArchive/SaveBundle work is its data/persistence prerequisite, not completion of the timeline UI. V20.72 also owns the dedicated nine-responsibility World Runtime and WorldEvolutionEngine candidate pipeline (world state → demand/gap → profession/skill/qualification/education/production candidates → rule/economic validation → world event → activation). Every Tick must record its time interval, ruleset version, input snapshot, random seed and result. PRE-11 cruise validates existing scheduling and long-span execution, not completion of this whole runtime/evolution engine. PRE-09 resources and PRE-10 interviews are prerequisites, not proof that autonomous tool acquisition, course scheduling, physical facilities or a full payroll/production loop are already delivered.
- **V20.73.0:** the broader six-category memory and virtual-consciousness program is later scope. V545 only establishes transaction-bound source provenance for the currently supported NPC memory evidence; it is not a complete memory/awareness system.
- **V20.74–V20.76:** spatial nodes, strategic spatial graph, travel and exploration. Current Country→City→Faction is an administrative/territorial/organization graph, not a spatial world map.
- **V20.77:** military UnitCohort recruitment/training/payroll/equipment/supplies/casualties/war execution. PRE-07's UnitCohort/UnitTemplate materialization and read-only roster do not implement those military operations.
- **V20.78:** market and production-chain simulation (materials, manufacturing, medicine/refining, supply and trade). PRE-09 resource/qualification/tool/blueprint foundations are not a completed production economy.
- **V20.79:** population, household, labor, education and social-structure simulation. Any future household/consumption model must preserve the highest content constraints: no hunger/food/rest needs or food industry, and no prohibited animal/monster/supernatural content.
- **V20.80:** client/platform adaptation and performance/scale work. The latest user direction is Godot as intermediate client and UE5 as final client. Keep the simulation/domain core engine-independent; clients are presentation adapters, not duplicate world simulators.
- **V20.80 final acceptance:** not module count or AI count; a real causal world loop must run end-to-end (resource discovery/acquisition → inventory → production inputs/results → market → money transfer → enterprise income/expansion → jobs → skill learning/education → population/organization change → further world evolution) and be executable, verifiable, saveable, replayable and recoverable. The current PRE stage establishes prerequisites; it does not claim this world-evolution loop is complete.

