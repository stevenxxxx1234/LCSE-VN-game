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

## 2. PRE-V20.72.0 requirement crosswalk

| Requirement ID | Authoritative source location | Scope | Current evidence classification | Phase acceptance |
|---|---|---|---|---|
| PRE-01 | Stage document: “V20.72.0阶段前的预备工程” → “第1）进一步完善功法体系” | Full technique taxonomy; state/active/passive modes; twelve potential ranks; five qualities; category templates; effect bands; descriptions and scene scope | Current feature branch contains V387–V410 candidate units for category/effect contracts, canonical templates/library, numeric template matrices, learning-source provenance, book/insight acquisition, AI example suggestions and save compatibility; all corresponding CI gates pass. Still requires requirement-by-requirement mapping for every technique category/subcategory, authoritative production-path coverage, narrative scene descriptions, authoring/runtime browser validation and save migration evidence. | NOT_ACCEPTED |
| PRE-02 | Same section → “第2）进一步完善功法运行等阶熟练度相关功法数值算法” | Potential rank vs runtime rank; high-potential early learning; runtime caps; spirit dual ceiling; four realms + 超然境; wisdom/gap/time/use contribution | V387–V410 implement candidate potential/runtime separation, low-rank learning vs character-capped runtime, progression realms, use-credit/proficiency rules, book/insight cross-path integrations, technique profile references and legacy 超然境 migration boundaries; focused and full regression CI passes. Still requires exhaustive integration/readback, old-save/browser validation and the remaining per-category numeric/scene balance verification. | NOT_ACCEPTED |
| PRE-03 | Same section → “第3）功法库及功法编辑” | One canonical technique library; manual/AI completion; bulk completion; reference examples; faction/shop/NPC generation shares canonical definitions | V387–V410 add a canonical technique definition/library, versioned templates and examples, imports, bulk construction, faction/course/book/insight references, provenance and save-bundle compatibility; CI gates pass. Remaining: verify every generation/commerce/NPC/faction consumer, full editor UX and browser IndexedDB persistence, plus acceptance against the complete category matrix. | NOT_ACCEPTED |
| PRE-04 | Same section → “第4）双修机制” | Preserve current interaction entry/flow; participant selection; scene-specific dual-skill selection; distinct growth calculations for protagonist and each female NPC | R1 source audit confirmed a generic-use leak: CharacterScreen exposes “施展/执行” for dual-only records and abilityService.useAbility checks female identity but not authoritative dual-scene context/target. Female NPC main-heart insight also lacks the required dual marker. Candidate v1 isolates dual bonuses from solo passive projection and adds a scene-only resolver, but no verified production caller, participant transaction/readback or full scene settlement exists. Close only within the existing dual scene; do not change mode dispatch or relationship authority | NOT_ACCEPTED |
| PRE-05 | Same section → “第5）…带女性标识的物品装备及功法…” | Unified female-only use/learn/drink/equip/practice rules at all relevant authoritative entry points | V411 adds female-only item eligibility at use/equip gates and preserves legacy missing-field behavior; dedicated and full regression suites pass. PRE-05 remains incomplete until female-only ability learning/use/practice and every authoritative access/transfer path are exhaustively covered. | NOT_ACCEPTED |
| PRE-06 | Same section → “第6）势力面板的加入准入条件…” | Real profession catalogue options, valid profession prerequisites and UI/domain consistency | V412 separates actual profession admission (Character.professions) from the legacy learned-skill gate, validates category/specialty/tier and wires editor controls without changing old defaults; CI passes. Full profession catalogue coverage and end-to-end persistence across all faction types remain open. | NOT_ACCEPTED |
| PRE-07 | Same section → “第7）申请势力和求职应聘为两个概念…” | Separate territorial residents/citizens, territorial ruler members, non-territorial association members, service-provider members and employer/employee contracts | V413–V418 add employment/membership/enrollment separation, three-way member/position/employee read models, explicit appointment/member semantics, optional five-tier policy configuration, and actual application-transaction creation/readback of B-layer membership records for enabled policies. Full V387–V418, V371, V305, NPC/two-mode/save regression CI passed. V418 preserves absent-policy legacy behavior, disabled-program blocking, the application-fee double-entry ledger and independent course Enrollment budgets; malformed historical member rows are not silently dropped by world sanitation. Still incomplete: member exit/expulsion status termination, manual member-role paths, source-backed contribution/spend/service/attendance receipts and automatic tier review, and A-layer territorial resident/citizenship/nationality/military identity. No legacy member migration is inferred. | NOT_ACCEPTED |
| PRE-08 | Same section → “第8）有地域归属，分支；但是没有分部势力归属分支” | Multi-level HQ/branches/subsidiaries, regional deployment, command/control/ownership/equity/management distinction | R1 has partial HQ/administrative hierarchy; current hierarchy validation is limited and governance/equity relation semantics are incomplete | NOT_ACCEPTED |
| PRE-09 | Same section → “第9）职业管理及编辑库” | Profession definition library, profession/skill trees, level tracks, qualification/material/learning path, gender/unique/private-service rules, world-demand evolution | R1 has job contracts/profession skills and job records; no accepted canonical Profession Definition/Career Catalog and full authoring/runtime lifecycle | NOT_ACCEPTED |
| PRE-10 | Same section → “第10）…点击应聘后，弹出应聘面板进入应聘流程” | Player-controlled one-to-three interviewer selection; 1–7 interview rounds; strategy/evidence evaluation; negotiation; contract; player-only special application route | R1 has NPC job search/application/employer review and a hire service; full player-facing multi-round interview flow not proven | NOT_ACCEPTED |
| PRE-11 | Same section → “第11）巡航模式需要具备一个长时间跨度” | Year/decade cruise; world/NPC/relationship/environment/event synchronization; narrative summary based on committed facts; retain present interaction flow | R1 has world-time advancement and scheduler foundations; long-range equivalence, event budget, recovery and real browser verification not accepted | NOT_ACCEPTED |
| PRE-12 | Same section → “第12）目标数据流” | Append-only scene history, per-world Archive Generation, cursor/transaction rollback, atomic new-world switch, immutable archive references, compact NPC state | R1 has a substantial Story Archive repository with generations/cursors and tests; full world-isolation/export/rollback/failure-injection matrix remains open | NOT_ACCEPTED |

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
