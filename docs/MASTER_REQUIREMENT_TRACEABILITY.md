# Master Requirement Traceability — VN Simulator

This is the master cross-reference between the authoritative stage specification, the project's planned deliverables, current R1 evidence and future acceptance records.

**Authoritative stage source:** `VN Simulator V20.72.0—V20.80.0 阶段详细内容扩展`  
**Current roadmap state:** PRE-V20.72.0 / 前置预备工程  
**Current release state:** No roadmap stage accepted yet.

**Frozen R1 version crosswalk:** archive label `V20.73.72.4-R1`; npm package `20.73.72+4`; app-visible `VERSION`/`APP_VERSION` `20.73.72.1`; baseline SHA-256 `ca012c5fc0012f5bcd605c119699377d1f90e8642aa2f7ff5ac2fc7e6130ee31`. These identifiers are tracked separately; see `R1_BASELINE_VERSION_CROSSWALK.md`.

## 1. How this matrix is used

- Every requirement is assigned a stable ID.
- The exact source subsection is retained so the roadmap can be audited against the original document.
- A requirement can be implemented in existing R1 code but is not complete until its required domain path, integration, save behavior, replay and runtime acceptance evidence exist.
- R1 findings, candidate code, and accepted release code are separate evidence classes.
- A phase is not accepted merely because all its headings have code or unit tests. The phase-level release gate in `docs/RELEASE_GATES.md` applies.

## 2. PRE-V20.72.0 requirement crosswalk — current status pointer

The detailed live implementation crosswalk is maintained in **`docs/engineering/PRE_V20_72_PREPARATORY_CROSSWALK_LIVE_2026-12-26.md`**. That file is the single current status ledger for PRE-01—PRE-12; this master document retains the stable source requirement IDs and their acceptance boundaries, but must not duplicate stale per-commit implementation details.

| Requirement ID | Authoritative source location | Current evidence classification | Remaining acceptance boundary |
|---|---|---|---|
| PRE-01 | “V20.72.0阶段前的预备工程” → “第1）进一步完善功法体系” | Core taxonomy, canonical templates, numeric effect matrix and template consumers implemented; V389–V410/V507/V510; V551 calibration test passed in Browser Run #87, accepting current V2 coefficients for the V20.72.0 pre-stage without retuning. | Full PRE #1520 acceptance; special/ordinary combat scope and all consumer/authoring/browser/old-save joint acceptance. |
| PRE-02 | Same section → “第2）进一步完善功法运行等阶熟练度相关功法数值算法” | V2 potential/runtime/mastery model implemented with V387 and integration tests; legacy projection/migration boundaries present; V551 numerical calibration test passed in Browser Run #87. | Full PRE #1520 acceptance; close all acquisition/training/study/insight/practice/combat/passive/academy/readback and legacy-save paths; validate 超然境 effects. |
| PRE-03 | Same section → “第3）功法库及功法编辑” | One canonical definition/library, authoring, AI suggestions, bulk/import/version/reference and V507/V510 generation gates implemented; V550 initial protagonist technique bootstrap is implemented and wired into atomic world.initialize; pure contract + real Chromium opening-world readback passed in Browser Run #87. | V550 Full PRE #1520 gate; close the complete acquisition/import/legacy-save matrix. |
| PRE-04 | Same section → “第4）双修机制” | **CLOSED** — V496–V504/V536–V542; real Chromium production dialog→dispatch→24h world advance→settlement→archive readback verified. | Reopen only for a demonstrated regression; do not recreate this unit. |
| PRE-05 | Same section → “第5）…带女性标识的物品装备及功法…” | **CLOSED** — V411/V525-01/V526-01; lifecycle and authoritative access matrix passed. | Reopen only for a demonstrated regression; do not weaken or duplicate the gate. |
| PRE-06 | Same section → “第6）势力面板的加入准入条件…” | Faction skill/cultivation admission and profession identity admission are separate; V412 targeted coverage exists. | Cross-system hire/admission, legacy-save and Undo/persistence joint acceptance. |
| PRE-07 | Same section → “第7）申请势力和求职应聘为两个概念…” | A/B/C territory, membership and employment separation; Cohort graph, snapshot, SaveBundle/Undo and WorldStore gates V533–V535 implemented. | Exact PRE workflow acceptance and remaining stage-scope checks; military UnitCohort operations are V20.77, not PRE. |
| PRE-08 | Same section → “第8）有地域归属，分支；但是没有分部势力归属分支” | V430/V431/V502/V506/V508/V509/V547 organization graph, editor, reference closure and read-only overview implemented; real Chromium V547 readback passed in Browser Run #87. | Full PRE #1520 and editor/persistence/legacy-reference joint acceptance. |
| PRE-09 | Same section → “第9）职业管理及编辑库” | Profession definitions, profiles, qualifications, courses, books/tools/facility blueprints, issuer and uniqueness/resource boundaries implemented (V467–V532, RES-01–08). | Full PRE CI and stage boundary acceptance. Autonomous tool acquisition/course scheduling and physical facilities must be handled in their designated later stages, not fabricated here. |
| PRE-10 | Same section → “第10）…点击应聘后，弹出应聘面板进入应聘流程” | V446–V466 multi-round interview, V530-04 authoritative hire integration, V540 browser salary-acceptance slice implemented/verified; Browser Run #87 re-passed V540 source-bound salary acceptance/no-auto-hire boundary. | Full joint player interview→approval→single hire service→contract/payroll/readback and protected dual-mode branch acceptance in Full PRE #1520. |
| PRE-11 | Same section → “第11）巡航模式需要具备一个长时间跨度” | V500/V501/V503, V529-01–06, V530-02/03, V531-01/02, V539 cover production long cruise, NPC work/study/insight/practice/social and browser interruption recovery; Run #1500 V529 3,600-day step passed before later V545 runner failure; Browser Run #87 V539 recovery passed. | Full PRE #1520 360/3,600-day rerun and downstream PRE gates; finish archive/transaction retry and cross-system recovery evidence. |
| PRE-12 | Same section → “第12）目标数据流” | Append-only StoryArchive/Generation/Cursor, SaveBundle import/export, rollback/recovery and V545 NPC memory transaction provenance implemented; V545 self-contained build preflight passed in Browser Run #87; V548 **CLOSED** real Chromium ten-year archive/tamper/import recovery (3,600 scenes/225 chunks); V549 **CLOSED** real Chromium pre-import backup restoration. | V545 final Full PRE #1520 regression gate; finish remaining legacy migration/fault-recovery matrix. |

**Current verification snapshot (2026-12-31):** active branch `feature/pre-01-02-technique-progression`; GitHub repository API `pushed_at=2026-12-30T23:18:50Z`; current branch HEAD `d5e4cba74ff5ec752e22498343834ac0a7a00797e357c00f8e5e000bfd02a176` is documentation-only, while the latest code/test checkpoint remains `eedef9a6f095046c749f9655e8084777bf8a7da408e7d6fe481b8c98c518d3e4`; `package.json.version=20.73.72+4` is package metadata only and does not imply V20.72/V20.73 roadmap-stage acceptance; Browser Run #87 (`52858634690`, HEAD `392ffd97c34ab1733d95bee1d186d6f7f25a6d2cb69dc1e9d23e140ba38feb06`) completed successfully: V545 build preflight, V550 and V551 unit tests, B01 interruption recovery, V550 real opening-world bootstrap, B02 ten-year SaveBundle export/import/tamper rejection and V549 pre-import backup restore. Diagnostics: 3,600 archive scenes/225 chunks, tampered archive rejected, backup gameTime48/cursor3600/final scene restored, one protagonist definition `source: world`, tier1/potential4/proficiency0; V547 organization overview, V540 salary acceptance, V539 interruption rollback and V537/V542 dual-mode dialog paths passed. Full PRE Run #1500 (`52848076168`, HEAD `208e104`) passed the PRE-11 3,600-day cruise but failed final V545 compile due missing Character augmentations; commit `a3859f3` expanded the build. Full PRE Run #1519 (`52857146542`, HEAD `a3859f3`) failed at initial typecheck due V550 raw candidate typing; commit `eedef9a6` fixed it. Full PRE Run #1520 (`52857442253`, HEAD `eedef9a6`) has passed full TypeScript and is currently running PRE-11/V529-01 3,600-day cruise (step141), with no failed steps. V545/V550/V551 full-PRE acceptance and all later gates remain pending; no PRE-V20.72.0 phase has been RELEASE_ACCEPTED.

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

