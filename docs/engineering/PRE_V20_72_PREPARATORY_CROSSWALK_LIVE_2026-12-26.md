# V20.72.0 前预备工程：实时源码交叉核对（2026-12-30）

> 本文是本轮恢复后基于实时分支源码、测试和 CI 得出的唯一实时 PRE-01—PRE-12 交叉核对入口。它不是阶段验收，也不把历史设计稿或旧检查点当作当前实现事实。后续实质工程单元完成后，应在同一文档中更新对应状态与证据；不要另建同目标索引。

## 1. 本次审计基线

- 仓库：`stevenxxxx1234/LCSE-VN-game`
- 活动开发分支：`feature/pre-01-02-technique-progression`
- 最新生产/测试代码 HEAD：`7e6bffd40278f5731c08ad38de8581dbd4d9b7dfd3d830df844d8693af5fad1b`（V545 引入 active transaction getter 后，对 PRE-11 cruise harness 的 mock module 补齐同名 getter）。随后 `3048738`、`24e5d1d` 为报告同步提交，不改生产/测试代码。本次 API 核对 repo `pushed_at=2026-12-30T20:25:08Z`；恢复时重新查询 pushed_at 与 active ref。V547 后续浏览器测试提交为 `e197a53...`，其后的 `fbcb745...`、`c47a518...` 仅同步文档。
- Run #1494 / `52823917592` 在旧 HEAD `b3d6ecf...` 失败于 PRE-11 step 140：`actionHandler.ts` 新增的 `getActiveTurnTransactionId()` 在生产 `turnTransaction.ts` 中真实导出，但 PRE-11 integration harness 的 `./turnTransaction` mock 缺少该导出，导致运行时 `TypeError: getActiveTurnTransactionId is not a function`。这是测试 harness API parity 缺口，不是生产事务服务错误。
- Run #1495 / `52830230053`（SHA `87d2948...`）包含 V544 第二处 V335 negative fixture 修正，但不包含 PRE-11 mock getter 修复；它不是最终验收候选。Run #1496 / `52830597917`（SHA `7e6bffd...`）包含 V544 两处 fixture corrections 与 PRE-11 mock getter 修复，当前排队，是最新完整 PRE 验收候选。
- V544：测试负向 fixture 必须在完整 `worldCountries` 图谱中的权威 faction row 设置缺失成员，才能真正进入 member identity resolver；不能只修改传给函数的 faction 参数而遗漏权威图谱。生产代码保持 V533 完整 Cohort graph gate。
- PRE-11/V545：WorldTick 的三种 NPC memory 写入需要当前 active TurnTransaction ID。生产 getter 本身存在且有完整实现；PRE-11 测试 harness 现在通过 `getActiveTurnTransactionId() { return activeTransactionId; }` 暴露相同契约。
- Run #1475 与 #1485 的 360/3,600 日生产 WorldTick step 140 曾通过；Run #1494 证明 V545 新增调用必须同步到所有测试 doubles。Run #1496 将重新验证 360/3,600 日运行。
- PRE-10 V450—V466 Node/source guards 与 V530-04 真实雇佣服务集成已在 Run #1475 steps 77—93 通过；V540 真实 Chromium 薪酬接受切片在 Run #63/#64 通过。PRE-04/V542 真实 Chromium E2E CLOSED。
- V545 已加入 `package.json` aggregate test sequence、完整 PRE workflow final regression matrix及 artifact。Run #1496 必须通过 TypeScript/build、PRE-11、V335、V545 与全部后续回归/artifact 才可标记 CI_VERIFIED。V547 的后续真实浏览器验收已由 Run #66 通过；Full PRE Run #1498（触发 SHA `e197a53...`）排队验证 V547 domain/source gate 与完整阶段回归。
- 本文仍是唯一实时 PRE-01—PRE-12 交叉核对入口，不是阶段验收。单元实现、专项测试、完整 CI、真实浏览器运行、存档恢复和阶段 RELEASE_ACCEPTED 必须分别标记。

## 2. 状态定义

- **实现并有针对性测试**：当前源码和针对性测试可相互对应；不自动等于运行时或阶段验收。
- **部分实现**：已有真实代码，但规划要求的完整执行闭环、跨域连接、持久化、恢复或回归证据仍有缺口。
- **未验证/未闭合**：本次没有足够源码和测试证据证明规划要求已经完整实现。
- **阶段未验收**：除逐单元测试外，仍需跨系统验收、回放、存档兼容、构建、基线和发布验收材料。

## 3. PRE-01—PRE-12 实时交叉核对

| 单元 | 当前状态 | 已核实的主要源码/测试 | 尚未闭合的规划要求 |
|---|---|---|---|
| PRE-01 功法模板、分类、数值与效果类型 | 20 个模板身份、22 个范例、类别×效果模式×作用域数值矩阵、统一库及 NPC/势力/初始主角引用门禁已实现；V551 已完成 PRE 阶段数值校准并接受现有 V2 系数；完整阶段未验收 | `domain/techniqueTemplateRules.ts`、`domain/techniqueRules.ts`、`domain/abilityCatalog.ts`、`domain/generatedNpcTechniqueRules.ts`、`domain/initialTechniqueBootstrapRules.ts`；V389/V395/V400/V406/V410/V507/V510/V550/V551 | V507 对 processSimulationAction 整批 NPC 功法在任何角色/世界写入前 canonicalize；V510 对势力快照和模板人物按 definitionId/version 水合；V550 对初始主角功法在 world.initialize 中原子创建定义并链接。V551 校准时间边界与 PASSIVE_EP_GROWTH_V1 对比，不修改系数。剩余：Full PRE CI、特殊/普通战斗作用域及所有消费者的联合验收。 |
| PRE-02 潜力等阶、运行等阶、熟练度与掌握境界 | V2 版本化进度计算器已实现；V551 对 1pt/h、悟性+10%/阶、能力等级差+20%/阶、成功使用+1点、24h动作上限完成数值校准并接受用于 V20.72.0 预备阶段；完整阶段未验收 | `domain/techniqueProgressionRules.ts`、`domain/abilityRules.ts`、`domain/numericRulePack.ts`；V335/V387/V551 | V2 保持 potential/runtime 分离、overflow carry、角色能力上限、精神功法 min(cultivation, spirit)、主动成功使用 watermark。V551 模拟 12 阶完整掌握时间并与既有修为 EP 时钟对比；不更改现有游戏公式。剩余：Full PRE CI 与 read/write/training/study/combat/legacy save 的联合验收。 |
| PRE-03 统一功法库、书籍/模板/编辑和世界内容生成 | 核心库、编辑/AI提案/批量/导入/范例/版本/存档、V507/V510 生成入口及 V550 初始主角 bootstrap 已实现；V550 真实 Chromium 开局读回通过；完整阶段未验收 | `domain/techniqueLibraryRules.ts`、`domain/techniqueLibraryImportRules.ts`、`domain/initialTechniqueBootstrapRules.ts`、`components/TechniqueLibraryPanel.tsx`、`stores/useWorldStore.ts`、`services/actionHandler.ts`；V390—V410/V507/V510/V550 | V550 Browser Run #87（52858634690，HEAD 392ffd97）真实调用 startGame，验证 WorldStore 中一条 source=world 的定义与主角 definitionId/version 一致，runtime tier=1、potential=4、proficiency=0。剩余：V550 Full PRE CI、书籍/悟道/导入/旧档等完整联合验收。禁止建立平行功法库。 |
| PRE-04 双修场景专用效果 | <badge> CLOSED </badge> V496—V504 规则/结算/事务、V536—V539 归档/浏览器单元与 V542 生产 Dialog→dispatchGameAction→24h world.advance→权威结算→StoryArchive reload E2E 全部闭合；Run #52807334792 真实 Chromium PASS | `domain/dualCultivationSceneRules.ts`、`services/dualCultivationSettlementService.ts`、`components/DualCultivationSceneDialog.tsx`、`StorySegment.dualCultivationScene`；V496—V499/V504/V536—V542 | V536 验证归档回滚，V537 验证生产对话框筛选/默认主心法/辅助功法显式选择/十年上限/无效输入不推进，V538 验证完整 snapshot 提交与刷新读回，V542 验证真实点击确认、生产叙事请求、单次 24h 推进、权威 EP 结算、TurnTransaction/StoryArchive commit 与刷新后完整 snapshot 深比较。女性专属功法只作为女性参与者的场景贡献，不赋予男性主角普通技能；只有主角与选定女性 NPC 获得场景 EP 增量，普通 NPC 不获场景奖励。双模式与普通交互目标不变。报告：`PRE_V20_72_PRE04_DUAL_CULTIVATION_SCENE_DISPATCH_E2E_V542.md`。PRE-04 CLOSED，不重复建立 V542 或重做 V496—V504/V536—V539。 |
| PRE-05 女性专属物品/能力限制 | <badge> CLOSED </badge> V411 + V525-01 + V526-01 全生命周期与能力/物品交互矩阵通过；Run #1342 169/169 成功 | `domain/femaleOnlyRules.ts`、`domain/characterEquipmentSlotRules.ts`、`domain/equipmentRules.ts`、`domain/itemTransaction.ts`、`services/ecsManager.ts`、`stores/useCharacterStore.ts`、`domain/saveBundleContract.ts`、`services/turnSnapshotContract.ts`、`services/abilityService.ts`、`components/CharacterScreen.tsx`、`components/InventoryScreen.tsx`；V335/V411/V525-01/V526-01 | 非女性角色（含非女性主角）的“情爱内衣/情爱丝袜”两个键必须不存在，null own key 亦拒绝；Store水合、ECS、SaveBundle、Undo均有对应验证。女性专属能力学习/使用/装备/传授/战斗与悟道UI选项按性别及femaleNpcOnly限制；专属物品Equip操作对非女性持有人隐藏。转移/赠与/交易/出售语义与旧档缺少femaleOnly标记兼容保持。V367水合、V372真实Undo、V525结构、V526交互步骤均在Run #1342同一HEAD通过。通用消耗品执行机制不存在，不擅自发明。PRE-05 CLOSED；禁止重复建立同目标单元。 |
| PRE-06 势力准入与职业准入分离 | 实现并有针对性测试 | `tests/v412-faction-profession-admission.test.mjs`、现有 Faction Admission / Profession 校验 | 维持“技能/修为门槛”与“职业身份/职业门槛”独立；仍需纳入跨系统入职和旧存档验收，不建立第三套准入权威。 |
| PRE-07 领地身份、组织成员、雇佣、贡献与人口/队伍 Cohort | A/B/C 身份分离、MemberCohort/UnitTemplate/UnitCohort、V444 物化和 V445 只读 roster 已实现；V533/V534/V535 补齐快照、SaveBundle/Undo 与 WorldStore 写入图谱门禁；阶段准备层仍待完整 CI/范围验收 | `domain/factionMembershipRules.ts`、`domain/factionCohortRules.ts`、`services/factionCohortMaterializationService.ts`、`stores/useWorldStore.ts`；V413—V445/V533—V535 | V533 在初始势力快照捕获与 templateToCountries 两条路径校验完整 Cohort 图谱；V534 在主 SaveBundle、每个历史 TurnSnapshot 与 Undo applySnapshot 写入前校验；V535 在 `_internal_setCountries` 权威命令 preflight 与 commit callback 双重验证。Run #28 Chromium 验证 V535 无效图拒绝且 live countries/worldVersion 不变；Run #1475 steps 180—182 均通过。A 领地身份、B 组织成员、C 雇佣继续分离。UnitCohort 的军事招募、训练、军饷/维护、装备药品消耗、伤亡与战争运行属于 V20.77 后续阶段，不在 PRE 工程中伪造为已完成；V445 仍是只读 roster。 |
| PRE-08 多层级组织总部/分支/子公司、显式控制权与股权 | V430 多层级 domain graph；V431 既有编辑器/权威保存；V502 删除引用保护；V506 FactionId SaveBundle/Undo closure；V508 CharacterId equity closure；V509 初始快照股东身份重绑定；V547 组织层级只读总览已实现，Browser Run #87 真实 Chromium 通过；Full PRE #1520 联合门禁仍在运行 | `domain/factionOrganizationStructureRules.ts`、`components/FactionOrganizationEditor.tsx`、`components/FactionOrganizationOverviewPanel.tsx`、`services/factionIdentityService.ts`；V430/V431/V502/V506/V508/V509/V547 | V430 覆盖 HQ→区域分公司→地方分部、多国子公司、parent/control/equity 三图分离与环检测；V431 编辑器复用 `saveFactionOrganization`，完整图验证在 authoritative save 前、readback 后；V502 阻止被引用 Faction 删除；V506/V508 闭合 FactionId/CharacterId 主档与 Undo 引用；V509 捕获并重绑定非成员 Character 股东；V547 在 Faction detail 中显示 parent/direct children/controllers/equity，invalid graph fail-closed，legacy faction 保持 UNCONFIGURED。Browser Run #87（`52858634690`）真实 Chromium 通过 V547 组织总览和 CharacterId readback；Full PRE Run #1520 重跑所有域门禁。股东投票权/董事会席位/委托管理合同不是 PRE 基础图谱的既有事实，不凭空扩建。 |
| PRE-09 职业定义、Job Profile、资格、课程/书籍/工具/设施资源 | V467 职业定义库已固定职业身份、5级生活职业/12阶修炼职业、性别/女性专属资格、私人服务目标与职业模板；V468—V495 编辑/候选/私服/岗位；V511—V532 资格、课程、Book/Tool/Facility Blueprint、NPC Job Profile 和唯一职业身份；RES-01—08 资源与访问门禁已有实现；PRE09 仍待完整 CI 与准备层边界验收 | `domain/professionDefinitionCatalog.ts`、`domain/professionJobProfileLibrary.ts`、`domain/professionQualificationLibrary.ts`、Course/Book/Tool/Facility Catalog、`professionToolItemBindingRules.ts`、`professionJobProfileCandidateEligibility.ts`；V467—V495/V511—V523/V528-01/02/V532/RES-01—08 | V467 保持生活职业 5 级与修炼职业 12 阶分离，定义性别/女性专属职业资格、私人服务对象和模板身份；V495 固定私服关系阈值为后续离职审查输入，不把低关系自动转成合同终止；V532-R2 按精确规范化职业标题判断未绑定旧岗位的世界唯一职业身份，技能类别/子类不足以证明职业身份，普通旧岗位保持 NOT_REQUIRED，生成岗位部分证据保持 UNKNOWN，直到绑定精确 Job Profile ID/version；V532-02 将唯一性规则接入 TurnTransaction commit、TurnSnapshot/Undo、主存档和历史快照 preflight。资格/课程：V511—V523 覆盖评估、证据账本、凭证发放、Book 学习回执、课程开设/讲师权限与 UI。资源：RES-01—07 闭合 Book/Tool 实物账本、持有/绑定/解绑、Course 准入、Job Profile 候选/雇佣及 NPC 求职证据交接；RES-08-A 只对未配置 Facility blueprint 的岗位 fail-closed，不虚构物理设施。NPC 自主工具获取/转移/绑定、选课/排程/出席/学习、私服关系驱动的主动离职审查属于 V20.72 后续 Employment Runtime；Facility 物理空间实例与访问属于 V20.74 Spatial Graph。资格撤销/续期生命周期当前为明确未来扩展，不作为 V20.72 PRE 清单之外的隐性验收门槛。缺失证据继续 UNKNOWN，不另建 Course/Offering/Receipt/Career Grade/Issuer 引擎。 |
| PRE-10 多面试官、1—7 轮、策略评估、薪酬接受与雇佣 | V446—V466 面试候选、选择、人物物化、策略、评估、1—7 轮、薪酬报价/接受回执均有针对性实现；V530-04 真实 hire 集成通过；V540 真实 Chromium 薪酬接受切片 CLOSED；Browser Run #87 重验通过；Full PRE #1520 联合门禁待完成 | `services/factionAdmissionInterviewService.ts`、`components/FactionAdmissionInterviewPanel.tsx`、Player Job Interview Rules/Panel；V446—V466/V530-04/V540 | Run #1475 steps 77—93 已通过 V450—V466，包含 1—7 轮 round state/strategy/scene/decision gates；V530-04 调用真实 `professionalService.hireCharacterToFaction` 验证正式 C 层雇佣；V540 在真实 Chromium 点击薪酬接受并验证来源绑定 receipt 与无自动雇佣副作用。Browser Run #87 再次通过 V540 applicant salary acceptance/source-bound quote/no-auto-hire boundary。V540 只关闭薪酬接受 UI 切片，不把接受报价当成 hire。仍需 Full PRE #1520 完成策略文本、物品/资金提案授权命令输入、女性面试官情爱分支遵循原双模式、AI 心声为非权威假设、C 层授权与合同写入唯一归属的联合门禁；不重复建立 V446—V466/V530-04/V540。 |
| PRE-11 多年巡航与 NPC/世界同步 | V500/V501/V503、V529-01—06、V530-02/03、V531-01/02 已接入生产巡航与 NPC 工作/学习/修炼/悟道/社交；V539 真实 Chromium/IndexedDB 24h 中断恢复通过；Run #1500 的 3,600 日 V529-01 cruise step 141 PASS，但该 run 后续在 V545 compile 失败；Run #1520 正在重跑 step 141 | `domain/storyCruiseRules.ts`、`components/GameScreen.tsx`、`services/actionHandler.ts`、`services/turnTransaction.ts`、`domain/worldScheduler.ts`、`domain/worldTickRuntime.ts`；V500/V501/V503/V529-01—06/V530-02/03/V531-01/02/V539/V545 | Run #1500（`52848076168`）step 141 的 3,600 日生产 WorldTick cruise 已通过，整体失败发生在之后的 V545 test-build gate，不是 V529；Run #1520（`52857442253`）当前再次运行 step 141。Browser Run #87（`52858634690`）通过 V539 production cruise plan + daily WorldTick + Chromium/IndexedDB interruption rollback。NPC 工作/学习/悟道/修炼/社交路径在真实 domain services 中执行；通用 WorldTick executor 仍仅 `world.signal.publish`。完整招聘/雇佣/排班/工资/产业闭环属于 V20.72 后续阶段，不提前混入 PRE。 |
| PRE-12 追加式完整场景历史仓库 | append-only Generation/Cursor、CAS 原子激活、SaveBundle embedded archive、回滚/迁移与浏览器恢复有实现和测试；V545 NPC 记忆来源事务绑定已实现且 Browser Run #87 预检 PASS；V548 十年 3,600 场景/225 chunks 与篡改拒绝、V549 预导入备份恢复真实 Chromium CLOSED | `domain/storyArchiveRules.ts`、`services/storyArchiveRepository.ts`、`stores/useStoryArchiveStore.ts`、`domain/npcMemoryEvidenceRules.ts`、`services/npcMemoryEvidenceService.ts`；V370/V372/V374/V375/V378—V382/B01/B02/V536/V538/V539/V545/V548/V549 | Browser Run #87（`52858634690`）通过 V545 self-contained build preflight、B01 interrupted-turn recovery、B02 SaveBundle export/import、V549 pre-import backup restore；读回 3,600 scenes/225 chunks、tampered import rejected、backup gameTime48/cursor3600/final scene 正确。V548/V549 子单元 CLOSED；V545 仍需 Full PRE #1520 final regression gate。旧档迁移/备份故障恢复矩阵继续由 V370/V372/V374/V375/V378—V382 和 Full PRE 联合验收；不得误写成 V20.73 完整六类记忆系统。 |

## 4. 当前可认定的检查点

1. 最新生产/测试代码 HEAD `e197a536...`；其后的 `fbcb745`、`c47a518` 仅更新报告。repo `pushed_at` 本次核对为 `2026-12-30T20:25:08Z`。
2. Run #1494 失败于 PRE-11 step 140，根因是测试 harness mock 未导出生产代码新增的 active transaction getter。生产 `turnTransaction.ts` 已有该导出；commit `7e6bffd` 修复 PRE-11 mock API parity。
3. Run #1495 包含 V544 第二处 V335 fixture 修复，但不包含 PRE-11 mock getter 修复；Run #1496 包含两者，是最新 full PRE 候选，目前排队。
4. Run #1475/#1485 的 PRE-11 360/3,600 日 production WorldTick step 140 曾通过；V539 真实 24h Chromium/IndexedDB 中断恢复通过。最新 V545 引入的 getter 必须由 Run #1496 重新验证。
5. PRE-10 V450—V466、V530-04 在 Run #1475 steps 77—93 通过；V540 在 Run #63/#64 真实 Chromium 通过薪酬接受 UI/收据/无自动雇佣边界。
6. PRE-09 V532/V541、PRE-07 V533—V535 在 Run #1475 对应 steps 157—182 通过；PRE-04/V542 真实 Chromium E2E CLOSED。
7. V545 已 wired 到 full PRE workflow/aggregate/artifact；Run #1496 仍执行 360/3,600 日 step 140。V547 已通过 Browser Run #66 的真实 Chromium parent/children/control/equity readback；Full PRE Run #1498 排队。PRE-05 CLOSED；PRE-04 CLOSED。

## 5. 阶段收尾的剩余工作队列（不重复已关闭单元）

1. **PRE workflow**：Run #1496（SHA `7e6bffd...`）包含 V544 fixture 修正与 PRE-11 mock getter 修正，正在 step 140；Run #1498（SHA `e197a53...`）包含 V547 且排队，是最新完整候选。不要再用 Run #1494/#1495 的旧 HEAD 重复做工。
2. **PRE-01/02**：保留现有模板矩阵与 V2 进度计算器；剩余是数值平衡、特殊/普通战斗作用域、技能消费者覆盖，以及所有读取/写入/训练/学习/战斗路径和旧档兼容联合验收。NPC 技法生成入口审计已闭合，不再新增重复 gate。
3. **PRE-03**：统一库、编辑/AI提案/批量/JSON导入/版本/引用扫描及 V507/V510 生成入口已实现；主角初始功法 bootstrap 已由 V550 实现，仍待完整 CI/新世界运行验收；浏览器 SaveBundle 导入/恢复由 B02/V548/V549 实际覆盖。
4. **PRE-04**：V542 真实 Chromium 生产旅程已 CLOSED；只在具体回归时修复，不重复 V496—V504/V536—V542。
5. **PRE-06/08**：准入分层与组织身份/成员/职位/控制/股权引用保护已有实现；完成跨域、旧档/Undo/主存档恢复验收，不建立第三套准入权威、组织图或股权/控制模型。
6. **PRE-07**：V533—V535 初始快照、SaveBundle/Undo 与 WorldStore 权威写入 Cohort 图谱门禁在 Run #1475 对应 steps 180—182 通过；军事招募/训练/装备/维护/伤亡属于 V20.77 后续阶段。
7. **PRE-09**：V532-01/02 与 RES-01—07 的 Book/Tool 绑定、Course 准入和 NPC 求职证据交接已有代码/CI；剩余关注 NPC 自主工具获取/转移/绑定与课程参与是否属于预备工程必要范围，Facility 物理实例/访问明确等待 V20.74 Spatial Graph。缺失证据继续 UNKNOWN。
8. **PRE-10**：V446—V466 负责 1—7 轮状态/策略/场景/结果/决策，V530-04 负责真实授权 hire service，V540 已通过真实 Chromium 薪酬接受。最终联合验收检查女性面试官情爱分支仍走原双模式、AI 心声不具权威写入权、薪酬收据不等于雇佣合同、C 层审批只调用唯一 hire service。
9. **PRE-11**：V539 真实 24h 中断恢复通过；Run #1475/#1485 360/3,600 日 Tick 曾通过，Run #1494 暴露测试 mock 对 V545 新 transaction getter 未同步，已修正，等待 Run #1496 重验。剩余是阶段级跨域归档/记忆/重试恢复证据。
10. **PRE-12**：B01/B02/V536/V538/V539 与 V545 覆盖归档、回滚、导入/导出、巡航恢复和 NPC 记忆来源追溯；仍需核对多年 archive chunk/manifest、损坏导入 fail-closed、备份恢复、旧档迁移。V545 仅关闭来源证据子单元，不等于 V20.73 完整记忆认知系统。
11. **最终 RELEASE_ACCEPTED**：按 `docs/RELEASE_GATES.md` 生成版本号与 Roadmap Stage 分离的完整交付材料（CHANGELOG、Feature Inventory、Domain Authority Matrix、Migration/Save Compatibility、Test/Replay/Regression/Build、Baseline Hash、Release Acceptance、源码包与恢复说明）；全部门禁通过前不得标记阶段完成。

## 6. 阶段版本交付门槛

本预备阶段现在**不得标记完成**。在交付前必须同时完成：
- PRE-01—PRE-12 每个单元逐项对应到唯一实现、唯一权威写入服务、针对性测试和明确的关闭状态；
- 人物、能力、职业、组织、招聘、世界时间、关系、归档/存档的真实跨域验收与回读；
- 双模式、女性专属、双修场景规则、全局内容禁令和旧存档兼容回归；
- 至少对关键跨域流程完成中断、重试、幂等和回放验证；
- VERSION、CHANGELOG、ROADMAP CROSSWALK、FEATURE INVENTORY、DOMAIN AUTHORITY MATRIX、DATA MIGRATION、TEST、REPLAY、SAVE COMPATIBILITY、REGRESSION、BUILD、BASELINE HASH、RELEASE ACCEPTANCE 等版本交付材料。

## 7. 不作为实时事实的旧资料

以下项目状态资料仅作历史记录，不能覆盖本文件对当前分支源码和 CI 的核实结果：`docs/engineering/CURRENT_PRESTAGE_CHECKPOINT_2026-12-25.md`、`docs/CURRENT_ENGINEERING_STATUS.md`、`docs/engineering/PRE_V20_72_PREPARATORY_AUDIT.md` 和旧的 `PRE_V20_72_RESOURCE_LIBRARY_UNIT_INDEX_V484_*` 文件。后续只允许一个实时 PRE 阶段交叉核对入口；历史报告不再平行生成相同目标的“当前状态”。


## 8. 最新 CI 诊断增补（2026-12-26T15:22Z）

- 本次核对时仓库 API 开发分支 HEAD：`5b151b39c0c55a218585c88a15cac49e7ed6eae57136e1528fe5c08eb68872d4`；最后推送时间：`2026-12-26T15:18:11Z`。
- Run #937（`51966815140`）在 V500 失败。日志显示测试仍要求 `services/actionHandler.ts` 内联出现 `world.advance:cruise:<requestId>:<sliceIndex>`。V501 已将该生成逻辑抽入 `domain/storyCruiseRules.ts::executeStoryCruiseTickPlan`，由执行器将 `commandId` 传给 `advanceTimeAndWorld(slice.hours, { commandId, ... })`；V501 专项测试已覆盖键格式、顺序、同 requestId 重放与失败停止。
- 本次只修正 V500 测试契约，使其检查当前执行器委托边界与 commandId 向权威 Tick 的传递，不改生产逻辑，不放宽普通 Tick 的上限、调度 LOD、任务预算或巡航切片语义。
- PRE-11 仍为部分实现：真实 1 年/10 年世界运行、外层 TurnTransaction 中途失败回滚/重放、NPC/工资/关系/归档时间守恒和浏览器保存恢复尚未通过集成验收。


## 9. PRE-11/V503 事务恢复验收单元（已提交并通过 CI）

- V503 复用既有 `services/turnTransaction.ts` 的真实快照/回滚路径与 V501 `executeStoryCruiseTickPlan`，不另建巡航事务或平行存档机制。
- 测试注入第二个 24 小时切片失败（第一片及第二片部分写入均已发生），断言顺序执行立即停止，并由外层 `TurnTransaction` 恢复世界时间、worldTickRuntime、worldEvents、GameStore 场景窗口、Append-only Archive Cursor、pending scenes、巡航标志及事务锁。
- 测试复用既有 V372 事务集成 harness；PRE-11/V503 与 PRE-04/V504 共用 `test:pre-04-pre-11-transaction-integration` 和一个 CI step，避免复制第二套 TurnTransaction mock/测试基础设施。
- Run #939 / `51969638617`：`success`，134/134 steps；V503 专项步骤成功，后续 V502、V442、V371、V305、既有技术/NPC/双模式/存档回归及验证记录上传全部成功。
- V503 不等于真实 1 年/10 年完整模拟验收；工资、雇主扣款、被动收入、班次、社交、修炼/悟道/书籍学习、年度/十年总结、浏览器保存恢复仍需进一步集成验收。


## 10. PRE-04/V504 服务边界收敛（已提交并通过 CI）

- 将原本内嵌于 `services/actionHandler.ts` 的 `settleCommittedDualCultivationScene` 原样提取到 `services/dualCultivationSettlementService.ts`；不改变公式、参与者校验、CharacterId 子命令键、权威写入、EP 回读或错误语义。
- `actionHandler` 仍在原有 `world.advance` 的 `beforeExecute` 中调用该服务；事务所有权仍属于现有 `executeAuthoritativeMutation` / `TurnTransaction`，未新建第二套事务或人物写入服务。
- V497/V499 源码契约测试同步检查应用编排边界与结算服务边界；V504 已对生产结算服务注入第二位参与者写入失败，验证首位参与者写入由外层 TurnTransaction 整体回滚。


## 11. PRE-04/V504 真实结算服务事务故障注入（已提交并通过 CI）

- V504 直接加载生产 `services/dualCultivationSettlementService.ts`，并在真实 `turnTransaction.ts` 快照/回滚边界内运行；权威 Character 写入服务用确定性测试替身模拟提交结果与第二位参与者故障，不替代生产代码路径的服务边界断言。
- 成功路径验证主角与女性 NPC 各自的 EP 目标增量、被动基线扣除、expectedEntityVersion、稳定 `dual-cultivation:scene:<segmentId>:<CharacterId>` 子命令键及权威回读。
- 故障路径让主角写入成功后再让第二位参与者写入失败，随后调用真实 TurnTransaction 回滚，断言两个 Character 的 EP 和 entityVersion 均恢复到快照。
- V504 与 V503 复用同一个 V372 TurnTransaction harness，统一脚本为 `test:pre-04-pre-11-transaction-integration`，不复制第二套回滚测试环境。
- Run #945 / `51972203960`：`success`，134/134 steps；V496—V504、PRE-09/RES-01—05、V502、既有技术/NPC/双模式/存档回归及验证记录上传全部成功。


## 12. PRE-04/V504 CI 修复记录（2026-12-26T15:54Z）

- Run #940 / `51970900705` 在 V497 静态契约测试解析阶段失败：本轮更新测试断言时把换行转义字符写入 ESM 源码，触发 SyntaxError；不是生产服务类型或运行失败。
- 已修复为真实换行并保留原断言；随后 Run #945 在 V497/V498/V499 和 V504 全部通过。


## 13. PRE-04/V499 测试契约同步（2026-12-26T16:01Z）

- Run #944 / `51971617276` 的 V499 测试失败原因是服务提取后，测试仍在 `actionHandler.ts` 查找被移入 `dualCultivationSettlementService.ts` 的差额结算表达式；生产代码与 V504 服务测试没有运行失败。
- 已将 V499 对“目标场景增量、被动基线扣除、最终增量回读字段”的源码断言改为检查新结算服务；保留 actionHandler 只负责原世界 Tick 顺序与服务调用的边界断言。V499 数值规则本身未改变。


## 14. PRE-01/PRE-03 既有实现复核（Run #945）

- PRE-01 不再列为“模板覆盖/数值矩阵待实现”：V389 验证模板契约，V395 验证 20 个模板身份/22 个范例，V406 验证数值与效果矩阵，V410 验证旧档进度迁移。当前只剩真实生成/获取生产入口的全覆盖审计和长期数值平衡。
- PRE-03 不再列为“玩家编辑、AI 批量提案、模板范例尚无证据”：V390—V409 已覆盖统一库、编辑、文本建议、批量创建、导入、范例生命周期/多样性/来源/并发、书籍/势力课程/商店/悟道引用和 SaveBundle。AI 只产生建议，不自动覆盖数值定义；导入/发布仍经过目录校验。
- 该复核来自当前源码与测试文件：`domain/techniqueLibraryRules.ts`、`domain/techniqueLibraryImportRules.ts`、`domain/techniqueTemplateExamples.ts`、`components/TechniqueLibraryPanel.tsx`、`stores/useWorldStore.ts`，以及 V390—V409 对应测试。后续不得重复建立同目标编辑器、AI 提案、批量导入、模板例库或进度服务。
- 仍未闭合的只有初始世界生成及 NPC 自主获取/生成等生产入口的完整统一目录核对；不确定的入口必须先查真实调用，不以测试覆盖清单推断所有生产路径都已连接。

## 15. PRE-04/PRE-11 最新全量 CI 结果

- 当前审计 HEAD：`bd6146f33ee1acba587ad3cc72c047839edd8da161751bd2bc6ee66e57ee88fa`；仓库 API 最后推送时间：`2026-12-26T16:02:10Z`。
- Run #945 / `51972203960`：`success`，134/134 steps。V497/V498/V499 源码契约、V500/V501 巡航、V503/V504 事务故障恢复、V502 组织删除引用阻断、PRE-09/RES-01—05、TypeScript、生产构建及既有保护回归均通过。
- Run #944 的 V499 测试曾因服务提取后仍从 actionHandler 查找结算表达式而失败；V499-R2 已改为检查 `dualCultivationSettlementService.ts`，未改变生产数值规则。Run #945 验证该修复。


## 16. PRE-08/V506 Faction 引用闭合（已提交并通过 CI）

- 将原有 parent/controller/equity 图校验扩展为统一 `validateFactionOrganizationReferenceClosure`，额外验证 `headquartersFactionId` 与 diplomacy `targetFactionId` 指向的 FactionId 仍存在；不把股权推导为控制权，不修改 A/B/C 成员或职业雇佣语义。
- `saveFactionOrganization` 的组织变更、完整 SaveBundle 主世界导入、Undo 历史导入和实际 `applySnapshot` 恢复均调用同一引用闭合规则；验证在恢复任何 live store 之前执行。
- V506 扩展既有 V228 SaveBundle preflight harness：验证有效图可导入，parent/headquarters/diplomacy 任一悬空引用均在写入前 fail closed，Undo snapshot 也拒绝无效图。
- V502 仍负责删除前的 incoming-reference blocker；V506 负责持久化/回退边界的 dangling-reference 拒绝，两者互补而不重复。


## 17. PRE-08/V506-R1 验证时机收敛

- 为避免每次创建 TurnSnapshot 都扫描完整世界势力图，引用闭合验证只在 SaveBundle 主存档导入、Undo 历史导入和实际 `applySnapshot` 恢复时执行；快照捕获仍沿用现有结构校验与权威写入边界，不增加每回合重复图遍历。
- 运行时恢复在 `ecsManager.fromJSON` 等任何 live store 写入之前 fail closed；Undo 导入使用同一 `validateFactionOrganizationReferenceClosure`。V506 测试增加顺序断言。


## 18. PRE-08/V506 组织写入边界统一

- `services/factionIdentityService.ts::saveFactionOrganization` 从较窄的 parent/controller/equity validator 切换到完整 `validateFactionOrganizationReferenceClosure`；同一图验证覆盖 parent/controller/equity/headquarters/diplomacy target，避免组织结构修改在已有悬空 diplomacy/headquarters 引用的世界中继续提交。
- V506 对该写入边界增加源码契约断言，确认不存在并行的较弱组织校验路径。删除仍由 V502 incoming-reference blocker 负责，不与更新校验混淆。


## 19. PRE-08/V506 既有 SaveBundle 源码守卫同步

- V506 功能断言已通过：主存档、Undo 历史和实际恢复的引用闭合拒绝有效。随后 V228 的旧源码守卫暴露一条历史断言仍寻找已被现行 StoryArchive 激活事务取代的 `idbWriteManyAtomic(writes)` 调用。
- 已将守卫改为验证 `validateSaveBundle(parsed)` 必须先于现行 `commitStoryArchiveActivation(activation, archiveExpectedManifestRaw, writes)` 原子激活边界；生产导入路径未修改，语义校验仍先于原子替换。


## 20. PRE-08/V506-R2 全量门禁触发

- V506 功能断言已在 Run #947 中通过；同一运行的 V228 历史源码守卫因旧原子写入函数名而失败，已更新为当前 StoryArchive 激活事务边界。
- 为确保修订后的 V228/V506 功能测试与源码守卫进入受保护工作流，CI step 已明确标记为 V506-R2；Run #950 已执行该完整 preflight 脚本并通过。


## 21. PRE-08/V506 组织编辑器契约同步

- Run #948 在 V431 组织编辑器测试处失败，原因是该源码守卫仍查找旧的 `validateFactionOrganizationStructure(nextCountries)`，而组织保存现在有意统一使用更强的 `validateFactionOrganizationReferenceClosure(nextCountries)`。
- 已将 V431 的领域断言与保存前验证顺序守卫更新为完整引用闭合函数，并明确标注 CI step；组织保存行为不回退到较弱校验。


## 22. PRE-08/V506 阶段验收回执

- 最新仓库 API 审计 HEAD：`dbdb5ad51432b248fbe4dd733a1e2356eb754a5010bbd2e490116ef5d1b8d75e`；最后推送时间：`2026-12-26T16:29:40Z`。
- Run #950 / `51975539484`：`success`，135/135 steps。V431 组织编辑器契约、V502 删除引用阻断、V506 主存档/Undo 导入/恢复引用闭合均通过；既有 V430/V433/V436/V438/V440/V442/V443/V451 组织、成员、职位与运营相关回归通过。
- PRE-08 的 FactionId 结构引用闭合可以标记为已验证。仍需在阶段总验收中检查 Character 类型股权持有人与人物权威记录的跨域引用是否应进一步校验；不得在未明确历史角色/已故角色语义前擅自拒绝旧数据。

## 23. PRE-07/V444 单人 MemberCohort 物化验收状态同步

- V444 既有报告中的“CI 尚待最终复核”历史文字已修正；本段是当前状态。
- Run #950 / `51975539484` 的 V444 step 63 `Run V444 transactional MemberCohort materialization` 为 `completed/success`。该运行同时通过全仓 TypeScript、生产构建、V441/V442/V443、V371 与既有技术/NPC/双模式/存档保护回归。
- 当前 feature HEAD `31b84a3e11ef4057420ea4858411a5f47f02ec7075bf83f7d4bd2622f8174310` 相对 Run #950 代码基线 `dbdb5ad51432b248fbe4dd733a1e2356eb754a5010bbd2e490116ef5d1b8d75e` 仅有文档变更；V444 报告本次同步也仅为验收状态记录，不含生产代码变化。
- V444 只关闭单人 MemberCohort 的 count-one 原子物化，不关闭整个 PRE-07；UnitCohort 军事实际执行、批量个体化策略、完整生产入口/旧档联合验收仍不得标记完成。

## 24. PRE-01/03 V507 世界模拟新 NPC 功法引用门禁（CI 待验收）

- 发现并封闭一个真实生产入口：`processSimulationAction` 接收 `aiService.simulateWorldAction` 的 `newNpcs: Character[]`，旧流程直接经过 CharacterStore 标准化并写入，未检查功法类 AbilityRecord 是否引用 WorldStore 的唯一不可变 TechniqueDefinition。
- 新增 `generatedNpcTechniqueRules.ts` 复用既有 `resolveAndValidateTechniqueAbilityReference`，不引入第二套定义快照比较；仅要求功法类技能引用唯一且快照一致，普通技能兼容行为不变。
- 整批检查放在主角更新、WorldStore 更新和 NPC 写入之前，任何一项引用缺失/不匹配都拒绝整个模拟写入，避免部分提交；不自动创建定义、不猜测数值、不删改 AI 能力。
- V507 专项测试覆盖合法引用、缺失引用、快照篡改、普通技能兼容、整批 fail-closed 和写入顺序；受保护 workflow 已新增 V507 step。
- 当前验证 run：#954 / `51992201330`，触发于 V507 代码/测试/workflow 提交，等待完成。此项只覆盖 world simulation 的新 NPC 入口，不代表初始世界模板、势力快照导入或所有 NPC 生成路径已完成全量审计。

## 25. PRE-08/V508 Character 股权持有人引用闭合（CI 待验收）

- V506 的五类 FactionId 引用闭合不包含 CharacterId 持有人；本次补齐该独立身份边，不改变股权与控制权分离原则。
- 组织编辑把 CharacterStore 权威人物集合交给统一引用验证；人物删除在 ECS 实体移除前检查股权入边，任何 forcePurge 都不能越过引用完整性。
- SaveBundle 主存档和 Undo 历史先完成与 ECSManager 相同的 legacy CharacterId 归一，再校验角色股权；运行时 applySnapshot 同样在 live mutation 前执行该检查。
- 新增 V508 测试与 workflow step；最终 Run #980 / `51993352868` 当前 pending。只有该 run 全部必要检查成功后，才将 V508 标记为 CI 验收完成。

## 26. PRE-08/V509 初始势力快照的角色股权身份闭合（CI 待验收）

- V508 关闭实时世界/SaveBundle/Undo 中的角色股权引用后，继续审计初始模板快照发现：旧快照只捕获成员/职位/申请/学员/管理身份，没有捕获非成员 character equity holder；重绑定也会保留源世界 holderId。
- V509 将角色股权持有人加入初始快照引用集合，缺失角色时拒绝创建；验证器检查 holderId 对应的角色快照；模板应用时重绑定为新世界 CharacterId，股权比例不变。
- 新增 V509 专项测试和 workflow step。Run #985 / `51993824417` 完整 workflow 137/137 success，关闭 V508；V509 专项 step 在 Run #1011 / `51996460516` success；该 workflow 随后只因 V510 测试 fixture 身份不一致而失败。fixture 已修正，Run #1016 / `51997189720` 当前 pending。

## 27. PRE-01/03 V507 与 PRE-08 V508 完整 CI 交付确认

- Run #985 / `51993824417`，commit `1d436f0a8f5efccf9d48078ddfbc7c862c2ef1b9f41960fe6727ce904ef0707b`：完整 workflow 137/137 success。
- V507 生成 NPC 功法库引用门禁、V508 CharacterId 股权引用闭合、V228 SaveBundle/Undo、V506 FactionId 引用闭合均已通过；全仓 TypeScript、生产构建以及既有 PRE-01/02、NPC、双模式、持久化、PRE-04、PRE-11、PRE-08 回归通过。
- V507 与 V508 的代码/测试/报告均已提交并完成 CI 验收；V509 是独立的初始模板快照股权身份重绑定单元，等待 Run #992。

## 28. PRE-03/V510 初始势力快照功法定义版本包（CI 待验收）

- V507 已关闭世界模拟 newNpcs 的 AI 功法定义绕过；V510 针对另一独立入口：InitialFactionSnapshot 保存人物技能实例但未保存其 TechniqueDefinition 版本，导致新世界恢复后技能引用悬空。
- 快照捕获现在收集被引用 definitionId 的完整版本历史，哈希/验证包含该定义包；模板应用在任何国家/人物写入前预检目标库、导入缺失版本并水合技能快照。旧式无引用技能继续兼容，旧快照的有引用技能只有在目标库仍能精确解析时才允许导入。
- WorldStore 通过新的 typed command 原子导入定义版本；相同版本内容冲突或版本历史不完整时 fail-closed，不覆盖既有定义。
- 新增 V510 测试和 workflow step。Run #1011 / `51996460516` 的 V509 step success；V510 step 因 fixture 使用旧 member CharacterId，在半截引用检查前触发缺失成员拒绝。已修正 fixture，Run #1016 / `51997189720` 是 fixture 修正后的首轮验证；随后增加完整版本历史与跨时点生命周期状态合并，Run #1020 / `51997782723` 包含最新代码/测试/workflow，当前 pending。


## 29. PRE-09/V512 Profession Course Offering and Session Runtime — 当前闭合点

- V511 的 tri-state 准入、精确版本完成回执和 Character 追加式账本保持为唯一课程完成证据权威；V512 没有新造课程目录或第二套回执。
- V512 新增 `domain/professionCourseOfferingRuntime.ts`：Offering 创建与容量上限、报名/退课、Session 排程和非重叠/总时长验证、Session 开始/完成、教师记录签到、考核记录、Offering 完成、基于实际出勤与考核构建 V511 完成回执，以及 enrollment 完成标记。
- 关键修复：候选准入必须读取本次 `input.character`，不能引用未定义的既有 enrollment；BLOCKED/UNKNOWN 测试必须针对真实存在的 offering；课程版本测试改为检验 Course—Profession 精确版本绑定，不把任意合法的后续课程版本误判为非法。
- Run #1060 / `52010682561`：触发 HEAD `7e6759eb3e640b05620b0612a28fbd01c6f48db6393903c3c9109bfceea7304f`，142/142 success；TypeScript、生产构建、V511、V512、V513、PRE-09 V492—V495、RES-01—05 和全套既有回归均通过。V512 是 step 114。
- V512 仅闭合领域运行规则，不宣称 WorldStore 持久化、SaveBundle/Undo、真实教师身份/资质/机构授权、资源持有证据、跨 Store 原子回执签发、NPC 自主选课或浏览器端到端已完成。V513 Career Grade 账本与规则已在后续单元闭合；下一单元为 PRE-09/V514 authoritative course offering persistence and transaction integration，需复用 V511/V512/V513，不重建课程库、Offering/Session 规则或 Career Grade 规则。
- 本预备阶段仍未验收；PRE-01—PRE-12 的跨系统运行、长时间模拟、存档恢复、双模式和内容禁令联合回归及最终发布材料仍需闭合。


## 30. PRE-09/V513 Profession Career Grade Progression — 当前闭合点

- V473 已有 Profession Definition 的 careerGrades 与 promotionRules 元数据，但没有 Character 职业生涯等级权威记录；候选资格和 V511 课程准入因此不能从既有 Profession.tier 安全推断 career grade。V513 补齐该缺口，且明确不把 Ability skill tier、Profession.tier 或 C 层 organizationPositionTier 当作职业生涯等级。
- 新增 `domain/professionCareerProgressionRules.ts` 与 Character 扩展 `professionCareerProgressions`：按 Profession Definition ID/version 固定职业路径，grade-1 为唯一初始基线；晋升收据追加式记录 from/to grade、请求键、source event、技能节点/前置节点证据、资格凭证 ID、可选可信 service hours 和确定性 evidence fingerprint。
- 只有通过精确版本 Job Profile 候选资格检查的正式入职，在同一个 `profession.hire` TurnTransaction 中才初始化 grade-1 记录；旧职业合同不从 `Profession.tier` 迁移推断，版本不一致需要显式迁移。
- V492 候选门禁现在对 minimumCareerGrade 使用 Character 职业路径账本：无高阶证据保持 UNKNOWN，低于门槛 BLOCKED，精确版本且等级足够才允许；新入门级（minimumCareerGrade=1）候选仍可走正常入职并初始化 grade-1。
- `promoteCharacterProfessionCareerV1` 通过 authoritative interaction transaction 重新校验定义/证据，追加一阶晋升收据并读回；不改变技能 tier、Profession.tier、组织职位、薪酬、雇佣合同或人物关系。
- 关键边界：职业晋升规则要求正数 `minimumServiceHours` 时，当前没有可信服务时长账本，服务层不接收调用方自报时长，故返回 UNKNOWN。V428 出勤只证明到岗，不能推断完整服务时长；V436 组织服务贡献记录也不能被偷换为职业服务小时。
- Run #1060 / `52010682561`：step 115 V513 success；step 5 全仓 TypeScript、step 6 production build、step 111 V492、step 112 V493、step 113 V511、step 114 V512、step 116 V494、step 117 V495、steps 118—122 RES-01—05，以及全部 technique/NPC/双模式/存档回归均 success；完整 workflow 142/142。
- V513 的领域规则、CharacterStore 保护边界、入职初始化、候选等级门禁和权威晋升服务已实现并通过全量 CI；但独立职业路径启动（非入职学习者）、旧合同职业等级迁移、正数服务小时来源、NPC Agent/World Tick 自动晋升、SaveBundle 精确版本交叉验证与专项 Undo/恢复测试仍未完成。下一单元 PRE-09/V514 专注 V512 Offering/Session 的权威持久化与 V511/V513 跨域证据/存档边界，不重建 V513 规则。
- Sections 24—28 中的 V507/V508/V509/V510 “CI 待验收”历史状态已由 Run #1060 对应 steps 123、133—135 及完整 142/142 结果 supersede；历史段保留仅用于说明修复来源，不再代表当前待验收状态。


## 31. PRE-09/V514-01 Profession Course Offering World Persistence — 当前代码检查点

- Unit: `PRE-09/V514-01`；代码提交链：`7d076dfc9d04`（WorldStore/SaveBundle/TurnSnapshot）、`d64229639f2e`（TurnHistory 导入预检）、`ad3189d525a7`（有效 assessment fixture）、`2ae183751c87`（V372 transaction test 新依赖桩）。
- 复用既有 V512 `ProfessionCourseOfferingStateV1`，没有另建课程目录、Offering/Session 状态机或完成回执账本。
- `WorldStore.professionCourseOfferingState` 在新世界初始化为空；通过现有 `visualNovelWorldState_v2` Zustand 持久层保存。
- SaveBundle 校验 Offering 引用的精确 Course/Profession 历史版本；TurnSnapshot 捕获和恢复同一 Offering state；TurnHistory 导入前以同一 SaveBundle 的课程/职业历史定义验证快照引用，缺失历史定义 fail-closed。
- 老存档缺少 Offering state 时维持兼容；V372/V503/V504 的旧事务行为由原有回归保护。
- Run #1062 曾因 V372 测试模块桩未覆盖新增依赖而失败；修复已包含在 Run #1065 触发提交中。Run #1065 完成前，V514-01 不标记 CI-closed。
- V514-01 不代表课程开课/报名/签到/考核已经有权威 mutation service；教师授权、资源证据物化、V511 回执跨 Store 原子签发仍属于后续 V514 单元。


## 33. PRE-09/V514-02 closure and V514-03 Offering runtime command boundary

- Earlier Run #1070 / `52025072096` completed 144/144 steps for the V514-01/02 baseline. It is superseded for current acceptance by Run #1081 / `52031886524`, which includes V514-03, V515-01 and all subsequent regression gates.
- V514-02 closes V513 Career Grade records against exact Profession Definition versions and V511 Course Completion receipts against exact Course/Profession snapshots, completed V512 Offering/Enrollment/attendance, and actual Character identities. SaveBundle main preflight, TurnHistory import preflight and TurnTransaction applySnapshot all use the same read-only closure. Missing/corrupt evidence fails closed.
- V514-03 adds a single authoritative `world.profession-course.offering.mutate` command boundary for create, enroll, withdraw, session start/completion, attendance, assessment and Offering completion. All writes join TurnTransaction; next-state reference closure is checked before mutation and readback is verified after.
- Enrollment evidence is derived from the Character's exact V513 progression, V493 qualification credential ledger and V511 prerequisite receipts. Caller-supplied evidence is not accepted. Required book/tool ownership and facility access are not inferred; missing materialized evidence returns UNKNOWN without issuing a command.
- Offering completion alone does not mint a Character completion receipt. `PRE-09/V515-01` now adds the separate trusted issuer service: one authoritative command appends the V511 Character receipt and marks the V512 enrollment completed with that exact receipt ID in the same TurnTransaction; deterministic retry, instructor authorization, dual-store readback and V514-02 closure are included. Its dedicated test and the complete Run #1081 / `52031886524` workflow both passed; full workflow result is 146/146 successful steps, including TypeScript, production build and existing technique/NPC/mode/persistence regression gates. Teacher/institution authorization and materialized Book/Tool/Facility evidence remain outstanding; V516-01/V517-01/V518-01 now provide the separate Profession/Course/Qualification Definition activation paths. Offering creation still requires exact active Course/Profession versions.


## 34. PRE-09/V515-01 Atomic Course Completion Receipt Issuance — current implementation checkpoint

- V514-03 deliberately stops after the Offering itself reaches `completed`; it does not mint a student receipt or mark every enrollment completed. This separation preserves the distinction between an event's completion and each learner's individually evidenced completion.
- V515-01 adds `services/professionCourseCompletionService.ts`. A live instructor assigned to the exact Offering issues a single immutable V511 receipt for one enrolled Character. The service derives the receipt from the exact pinned Course/Profession versions, the enrollment evidence snapshot, actual session attendance, recorded assessment, instructor and facility references.
- The Character receipt ledger and the WorldStore enrollment completion pointer are written in one `character.profession-course.completion.record` authoritative command and one TurnTransaction. The CharacterStore's existing origin/command guard is used unchanged.
- Before commit, the service checks the Offering revision, compares the Character ledger preimage, constructs the next state, and runs the same V514-02 read-only cross-domain closure. During mutation it reads back both stores and runs closure again; any error must roll back the transaction.
- Request and receipt IDs are deterministic. A repeated successful request returns the existing receipt only after checking that the caller is still an alive assigned instructor; replay does not execute another mutation.
- Dedicated test `tests/v515-profession-course-completion-issuance.test.mjs` covers successful receipt issuance, enrollment linkage, cross-domain closure, injected second-store failure/rollback, idempotent retry and unauthorized replay rejection. Run #1081 passed this test and the complete 146/146 workflow.
- V515-01 does not pretend that Book/Tool possession or Facility access has been materialized, and does not add a second course/receipt/career ledger. Required missing evidence remains UNKNOWN. Institution/teacher qualification, Facility world-instance/access evidence, and NPC learning automation remain distinct PRE-09 work; Profession/Course/Qualification Definition activation is subsequently closed by V516-01/V517-01/V518-01.


## 35. PRE-09/V514-03 and V515-01 acceptance checkpoint

- Current verified commit at the start of this acceptance update: `707a92c7711ebed379a8c49990f4073485404961a8abb7e843e5d64d636bfc2e`.
- GitHub repository API `pushed_at` at that checkpoint: `2026-12-27T00:31:20Z`.
- Run #1081 / `52031886524` verified that exact commit and completed successfully with **146/146 steps**. Full TypeScript check and production build passed; V514-01, V514-02, V514-03 and V515-01 dedicated tests passed; all existing technique, NPC, mode and persistence regression gates passed.
- V514-03 and V515-01 are now individually closed and indexed. They must not be reimplemented or restarted. Follow-on PRE-09 work must reuse the same Course/Offering/Receipt/Career Grade authorities.
- This does not close PRE-09 as a whole or the pre-V20.72.0 stage. Remaining boundaries include teacher/institution authorization, materialized Book/Tool possession and Facility instances/access, learner/NPC course participation, trusted credential issuance (distinct from Qualification Definition activation), and SaveBundle/browser/long-run integration beyond the current unit tests.


## 36. PRE-09/V516-01 Profession Definition Activation Evidence Gate — current checkpoint

- The existing editor intentionally creates `template` / `proposed` Profession versions, while ordinary updates reject direct activation. There was no authoritative activation command or UI path. V516-01 adds a dedicated approval path; it does not remove or weaken the original guard.
- Only the live protagonist can approve. The domain appends a new immutable active version and records approver ID, world hour and exact source version in the version record. For system seeds, the baseline is recorded before the active version.
- Activation is lifecycle-only: all substantive Profession definition content must remain unchanged. WorldStore checks dependent catalog revisions and runs existing Job Profile/Qualification compatibility checks before commit and readback.
- Existing historical references are not rewritten. New dependent Course/Qualification/Job Profile/Book/Tool/Facility definitions should bind the new active Profession version; any rebase of old definitions is a separate unit.
- Dedicated test `tests/v516-profession-definition-activation.test.mjs` covers seed/custom activation, append-only history, evidence provenance, invalid/stale/retired cases, direct-update bypass rejection and source wiring. Run #1093 / `52034619390` passed the full workflow 147/147.
- Course activation remained separate and is now closed by PRE-09/V517-01.
- Qualification Definition activation is separately closed by PRE-09/V518-01; it does not issue a Character Credential.


## 37. PRE-09/V517-01 Profession Course Definition Activation Evidence Gate — accepted checkpoint

- V479 intentionally creates Course Definitions as `draft`/`proposed`; ordinary update rejects direct activation, while V512/V514 Offering creation requires exact active Course and Profession snapshots. V517-01 adds the missing explicit activation path without creating an Offering or changing course delivery semantics.
- Only the live protagonist can approve. The Course's exact pinned Profession Definition version must already be active. Activation appends a new immutable Course version, changes only lifecycle/version, and records approver, world hour and source version.
- WorldStore uses `world.profession-course-library.activate`; protagonist identity/liveness, Course/Profession revisions, Qualification/Facility/Book/Tool/Job Profile dependency revisions, cross-catalog references and readback are checked. The command is registered in both the GameCommand type and runtime allowlist.
- The initial Run #1101 / `52039216622` exposed the missing runtime allowlist registration. This was corrected in commit `a495e7510262`; the final Run #1102 / `52040095077` passed **147/147** steps, including full TypeScript, production build, V516/V517 tests and existing technique/NPC/mode/persistence regressions.
- V517-01 does not create a class, schedule NPCs, enroll learners, issue receipts/qualifications, grant abilities, or materialize Book/Tool/Facility evidence. Missing resource evidence remains UNKNOWN. It closes only the Course Definition activation boundary.


## 38. PRE-09/V518-01 Profession Qualification Definition Activation Evidence Gate — accepted checkpoint

- V475/V476 intentionally keep Qualification Definitions in `draft`/`proposed` until a separate evidence gate. Ordinary updates reject direct promotion; V475 eligibility and credential issuance require an active definition. V518-01 adds the missing activation command without issuing any Character Credential.
- Only the live protagonist can approve. The associated Profession identity must exist and be active. The qualification schema currently binds Profession by ID, not exact version; V518 preserves this existing schema and does not introduce an unplanned migration.
- Activation appends a lifecycle-only immutable Qualification version and records approver Character ID, world hour and source version. Library validation enforces evidence shape, source/target lifecycle, source version and unchanged substantive qualification content.
- WorldStore reuses the existing qualification mutation transaction helper, rechecks protagonist identity/liveness at preview and commit, checks Profession/Qualification revisions, runs cross-catalog Job Profile reference validation and verifies readback. The new command is registered in both the GameCommand type and runtime allowlist.
- Dedicated test `tests/v518-profession-qualification-activation.test.mjs` covers active/inactive Profession gates, append-only history, invalid/stale/retired cases, direct-update bypass rejection, tampered evidence/content and UI/store/command wiring.
- Run #1110 / `52041116638` passed **149/149** steps, including full TypeScript, production build, V516/V517/V518 activation tests and existing technique/NPC/dual-mode/persistence regressions.
- V518-01 does not issue, renew or revoke Credentials and does not manufacture course completion, practice hours, Book/Tool ownership, Facility access, exam results, reviewers or issuer accreditation. Those evidence sources remain separate and missing evidence remains UNKNOWN.


## 39. PRE-09/RES-06 Physical Profession Book Binding — closed code/test unit

- The RES-06 code checkpoint `07b4fb9644ca293ab2ef4683e1f932596b5f72da90fad2499c6ef8ad9ec85adb` passed Run #1159 / `52053306295` with **153/153 successful steps**, no failures and no skipped steps.
- The final run includes full TypeScript check, production build, RES-06-R2 chronology/ownership validation, RES-06-R3 inventory-authoritative bind/unbind service, RES-06-R4 WorldState/SaveBundle validation, RES-06-R5 UI authority guards, V514-03 course enrollment integration, V372 TurnTransaction rollback and V237 transfer/recycle/destructive-operation protection, plus the existing technique/NPC/dual-mode/persistence regression gates.
- The R4 failure in Run #1158 was a stale assertion pattern, not a production validation defect: SaveBundle's shared optional-field validator correctly rejected malformed data with the persisted-field-format error. The assertions now match that fail-closed contract; no production check was relaxed.
- RES-06 report and resource unit index now mark the unit **closed / CI_VERIFIED**. It must not be recreated. Manual browser/IndexedDB and Windows-device acceptance remain explicitly unclaimed.
- Physical possession still does not satisfy V475 Book-study evidence. The existing NPC book-study and technique-book progression mechanisms remain separate; no study receipt, course receipt, skill or credential is fabricated.
- Repository API after the documentation sync reports `pushed_at=2026-12-27T04:00:11Z`; current branch HEAD is `15a29bd884dfe608c258ae9619a894a14ce669496a913f2c7762bb3caa0f8863`. The verified code SHA is the prior code checkpoint above; the latest two commits only update engineering records.
- PRE-09/V520-01 and V521-01/02/03 are now closed: trusted issuer registry, authoritative assessment ledger/reviewer authority, transactional persistence and the existing-library assessment panel. The next distinct evidence gap is V522-01 Profession Book Study receipts. Reuse the existing RES-06 physical Book binding history and player/NPC book-study execution; do not create another Book catalog. Credential issuance remains later and must not fabricate missing Book-study, Course, practice or prerequisite evidence.


## 40. PRE-09/V519-01 — Seven Profession Catalogs in TurnTransaction rollback

- Unit: PRE-09/V519-01; the gap was found by following the existing commitWorldCommand → executeAuthoritativeMutation → TurnTransaction boundary for the V516/V517/V518 activation commands. Seven versioned Profession catalogs were persisted in WorldStore/SaveBundle but were absent from the shared turn rollback snapshot, so a failed catalog mutation could leave catalog state outside the rollback envelope.
- New snapshots now capture the seven catalog states together: Profession Definition, Qualification, Course, Book, Tool, Facility and Job Profile. Snapshot contract validation requires all seven or none; it validates each catalog and the existing cross-catalog Job Profile reference graph before any restore mutates live stores.
- Restore validates and reinstates the exact catalog bundle from the snapshot, validates Book binding against the restored Book/Profession libraries, and runs the existing V514 career/course/offering closure against the restored Profession/Course libraries. The seven catalog states are written back in the same WorldStore restore operation.
- Legacy snapshots with none of the seven fields remain readable. For those snapshots, current catalog state is preserved rather than replaced by empty catalogs, because an old snapshot cannot truthfully reconstruct later catalog history. Null, partial and malformed bundles fail closed. Course Offering null state is also no longer normalized to an empty schedule during snapshot capture.
- V372 integration now mutates all seven catalog revisions inside a real TurnTransaction and proves rollback restores the exact prior revision/history, releases the transaction lock and creates no Undo entry. Dedicated V519 contract tests cover legacy compatibility, complete bundle acceptance, partial bundle rejection, corruption in each catalog and null catalog/Offering payloads.
- Run #1170 / 52055618481 verified exact HEAD 688be02f8bd6bdf690e92eb0ef1db9f847ce8d25669cad7a47b8d949b8b4236e: **154/154 successful workflow steps**, no failures or skipped steps. The V519 test output explicitly reported PASS; the full run also passed TypeScript, production build and existing technique/NPC/dual-mode/persistence regressions.
- Unit status: **closed / CI_VERIFIED**. No changes to profession eligibility rules, game mechanics, dual-mode behavior, relationship authority, content policy, NPC behavior or course/credential evidence semantics. Browser/IndexedDB manual E2E is not claimed.
- V520-01 supplies the trusted issuer registry/resolver and V521-01/02/03 now supply the authoritative assessment ledger, reviewer authority, transactional persistence and existing-library UI. Run #1229 verified the exact V521 code checkpoint with 158/158 successful workflow steps and no failures/skips. V521 does not issue credentials. The next distinct unit is PRE-09/V522-01 Book Study evidence receipts, grounded in the existing physical Book binding history and player/NPC study execution. Missing Course/Book/practice/prerequisite evidence remains UNKNOWN until authoritative sources exist.


## 41. PRE-09/V520-01 — Trusted Qualification Issuer Registry

- Unit: PRE-09/V520-01. V475 supplied issuer policy and an issuer snapshot containing an accredited boolean; V493 supplied the Character-owned credential ledger, but neither had a persistent trusted accreditation source. The unit closes that gap without creating a second Qualification catalog or new institution entity model.
- The new append-only registry stores issuer history against exactly one existing stable FactionId. Issuer kind is an immutable registry classification of that Faction; display name is read from the live Faction and is not duplicated. Registration, accreditation, suspension, reinstatement and revocation have explicit versioned transitions, global revision, per-issuer version and idempotent requestId.
- The trusted resolver derives the V475 issuer snapshot's accredited flag from current registry status. Registered-but-not-accredited remains false; suspended and revoked issuers cannot resolve for new issuance. The qualification definition's allowed kind and authorized issuer ID policies remain independently enforced.
- The authoritative mutation service is protagonist-only, requires a living valid CharacterId, runs through the existing GameCommand/TurnTransaction boundary, checks expected revisions, applies global content policy to the reason and verifies readback. No caller-supplied accredited boolean or next status is accepted.
- The existing Profession Qualification Library now opens the issuer management panel, showing current state and append-only history. WorldStore persists the registry; SaveBundle and TurnSnapshot validate it. Legacy saves/snapshots that omit the field remain compatible; null/malformed states fail closed. Faction deletion and country graph replacement cannot orphan any issuer history, including revoked records.
- Run #1193 / 52060127001 verified exact HEAD f83da04e7f7881ef0b40cb61679c53e013056e3a36077d03be10316392d15f2f: **155/155 successful workflow steps**, no failures or skipped steps. Dedicated issuer lifecycle, authoritative service, SaveBundle, TurnSnapshot and V372 rollback tests all emitted PASS; TypeScript, production build and existing technique/NPC/dual-mode/persistence regressions passed.
- Unit status: **closed / CI_VERIFIED**. This does not complete credential issuance, renewal/revocation, autonomous NPC accreditation governance or browser/IndexedDB manual acceptance. The later credential service must use the trusted resolver and existing Faction controller rules; missing assessment/Course/Book/practice/prerequisite evidence remains UNKNOWN.
- V521-01/02/03 are now closed and individually indexed. Next distinct unit: PRE-09/V522-01 Profession Book Study Evidence Ledger, reusing the existing RES-06 binding and ability-service book-study paths. Do not create a parallel Book catalog; only successfully completed study of an already-bound Profession Book may produce qualification evidence.


## 42. PRE-09/V521-01/02/03 — Authoritative Qualification Assessment closure

- V521 is split into three non-overlapping subunits to keep the evidence model, mutation/persistence boundary and UI independently testable and stage-integrable:
  - **V521-01 — Domain evidence ledger and reviewer authority.** `domain/professionQualificationAssessmentLedger.ts` adds append-only events pinned to exact Profession/Qualification definition versions and V520 issuer-registry revision/version. The assessment kind and score are checked against the pinned policy; pass/fail is derived from the immutable minimum score. Reviewer CharacterIds are resolved through existing Faction identity, organization and position rules. Candidate self-review is forbidden; reviewer count, role and position tier are checked; the acting reviewer must be among the reviewer set. Caller-supplied accredited status or outcome is not accepted.
  - **V521-02 — Authoritative command and persistence.** `services/professionQualificationAssessmentService.ts` and WorldStore route the mutation through the existing GameCommand/TurnTransaction boundary, enforce expected revisions/idempotency, bind the actor to the actual protagonist, verify write readback inside the transaction and recheck the committed state. TurnSnapshot and SaveBundle validate the assessment ledger against the complete seven-catalog PRE-09 bundle and V520 issuer registry. Legacy omission remains compatible; null, malformed or partial dependency state fails closed. V372 rollback integration proves exact restoration without an Undo entry.
  - **V521-03 — Existing-library UI.** `ProfessionQualificationAssessmentPanel.tsx` is reachable from the existing Profession Qualification Library. Reviewer options use the same authority resolver; the protagonist cannot sign in another character's place; the outcome is not user-selectable; evidence reference IDs are explicitly not presented as independently verified files or course artifacts.
- Code/test units: `domain/professionQualificationAssessmentLedger.ts`; `services/professionQualificationAssessmentService.ts`; `stores/useWorldStore.ts`; `services/turnSnapshotContract.ts`; `services/turnTransaction.ts`; `domain/saveBundleContract.ts`; `components/ProfessionQualificationAssessmentPanel.tsx`; `components/ProfessionQualificationLibraryPanel.tsx`; `tests/v521-profession-qualification-assessment-ledger.test.mjs`; `tests/v521-profession-qualification-assessment-service.test.mjs`; `tests/v521-profession-qualification-assessment-persistence.test.mjs`; `tests/v521-profession-qualification-assessment-ui.test.mjs`; `tests/v372-turn-archive-transaction.integration.test.mjs`.
- Reports: `PRE_V20_72_PRE09_QUALIFICATION_ASSESSMENT_LEDGER_V521_01.md`; `PRE_V20_72_PRE09_QUALIFICATION_ASSESSMENT_SERVICE_V521_02.md`; `PRE_V20_72_PRE09_QUALIFICATION_ASSESSMENT_UI_V521_03.md`.
- Run #1229 / `52126480604`, exact verified code HEAD `85919a5a4edbd5a918033bfe4bb86b8dd0a0aaacbc4d61d0006ab2d80e349f89`: **158/158 successful steps, 0 failures, 0 skipped**. Full TypeScript check and production build passed; V521-01/02/03 and RES-06-R2/R3/R4/R5 passed with the existing technique/NPC/dual-mode/persistence regressions.
- **Status: CLOSED / CI_VERIFIED.** This closes assessment evidence provenance only. It does not issue/revoke credentials and does not claim browser/IndexedDB manual E2E. Qualification evidence assembly still requires authoritative Course, Book-study, practice-hour and prerequisite-credential sources; missing evidence remains UNKNOWN.
- Next distinct unit: **PRE-09/V522-01 Profession Book Study Evidence Ledger**. Reuse the existing Profession Book catalog, RES-06 physical item binding state and both player/NPC ability-service book-study paths. First verify the actual item binding, study event and Character learning-source readback; do not count arbitrary BookIds or free-form claims.


## 43. PRE-09/V522-01/02/03 — Profession Book Study Evidence closure

- V522 is split into three independently indexed subunits, with no duplicate Book catalog or alternate transaction path:
  - **V522-01 — Append-only study evidence ledger.** `domain/professionBookStudyReceiptLedger.ts` records completed study of a bound physical Profession Book item, pinning the Character, physical item fingerprint, exact Book and Profession definition versions, RES-06 binding version, Character learning-source ID, ability ID, source event and study world-hour interval. The ledger validates the exact binding at both study start and completion and preserves the historical binding chain. Exact retries are idempotent; conflicting retries, malformed history and content-policy violations fail closed. Qualification evidence resolves only from receipts; missing required Book study remains UNKNOWN.
  - **V522-02 — Persistence and rollback.** WorldStore, SaveBundle, TurnSnapshot and TurnTransaction now include the ledger with its Book/Profession/RES-06 dependencies. Legacy omission remains compatible; null, malformed or dependency-incomplete state fails closed. The V372 parent transaction regression verifies rollback restores the exact receipt history.
  - **V522-03 — Player/NPC execution integration.** The existing player `studyAbilityBook` and NPC `executeNpcBookStudyDuringWorldTick` paths append receipts inside their existing authoritative mutation boundaries after Character skill/learning-source readback. Player timed study keeps its existing world-time pipeline; NPC study stays within the parent WorldTick and does not recursively advance time. Both paths verify the committed learning source and any required bound-book receipt after the command boundary, including cached-command replay. The physical book is not consumed.
- Code/test units: `domain/professionBookStudyReceiptLedger.ts`; existing `domain/professionBookItemBindingRules.ts`; `stores/useWorldStore.ts`; `services/turnSnapshotContract.ts`; `services/turnTransaction.ts`; `domain/saveBundleContract.ts`; `services/abilityService.ts`; `tests/v522-profession-book-study-receipt-ledger.test.mjs`; `tests/v522-profession-book-study-receipt-persistence.test.mjs`; `tests/v522-profession-book-study-runtime-integration.test.mjs`; existing `tests/v342-npc-book-study-worldtick.test.mjs` and `tests/v372-turn-archive-transaction.integration.test.mjs`.
- Report: `PRE_V20_72_PRE09_PROFESSION_BOOK_STUDY_EVIDENCE_V522_01_02_03.md`. Unit index: `PRE_V20_72_PRE09_RUNTIME_UNIT_INDEX.md` now records V522-01/02/03 separately as closed.
- Run #1250 / `52150344171`, exact verified code checkpoint `cd409b0e8de64fe1fb7d6cf380fb8b43db26865743395e703ecd92c3e07d5169`: **161/161 successful workflow steps, 0 failures, 0 skipped**. Full TypeScript check, production build, all V522 tests, existing PRE-09/RES-06 coverage and technique/NPC/dual-mode/persistence regression gates passed.
- **Status: CLOSED / CI_VERIFIED.** This closes only the authoritative Book-study evidence source. It does not issue/revoke qualification credentials, create missing verified practice-hour evidence, or complete PRE-09. The next work must inventory the actual practice/service-hour evidence sources and the V493 Character credential write boundary before defining a single non-overlapping credential evidence/issuance unit. Do not duplicate V511 Course receipts, V520 issuer history, V521 assessment events, RES-06 item bindings or V522 Book-study receipts. Browser/IndexedDB manual E2E is not claimed.

## 44. PRE-09/V523-01 — Unified Qualification Evidence Resolver

- V523-01 is closed as a read-only evidence assembly unit. It composes the authoritative evidence already produced by V493/V511/V520/V521/V522 and RES-06; it creates no parallel catalogs or ledgers.
- The resolver derives Character skill evidence against the exact pinned Profession skill-tree node, retaining the separate Character skill ID and Profession node ID; Course completion from V511 receipts and exact Course/Profession version pins; practical hours only from instructor-verified attendance intervals for Courses whose definition kind and delivered mode are both practical; Profession Book study only from V522 receipts for a physically bound Book with valid RES-06 binding history; assessment from the V521 ledger; trusted issuer from the current V520 registry snapshot; and prerequisite credentials from the V493 Character ledger.
- Work-shift attendance and private-service delivery are not practice-hour sources. Planned duration, arbitrary BookIds, free-form assertions, AI claims and caller-provided evidence snapshots are not accepted.
- Missing required evidence remains UNKNOWN; materialized but insufficient evidence is BLOCKED; malformed, tampered or mismatched provenance is CONFLICT.
- Files: domain/professionQualificationEvidenceResolver.ts; tests/v523-profession-qualification-evidence-resolver.test.mjs; report PRE_V20_72_PRE09_QUALIFICATION_EVIDENCE_RESOLVER_V523_01.md. The unit index records V523-01 as closed.
- Run #1270 / 52165226688, exact tested HEAD 26c4997159ab19228764369afb05773fecaa477cbb8b3de97422a93805736c1d: 162/162 successful workflow steps, 0 failures, 0 skipped. Full TypeScript check, production build, V523-01, V522, RES-06 and existing technique/NPC/dual-mode/persistence regression gates passed.
- Status: CLOSED / CI_VERIFIED. This unit does not issue/revoke credentials and does not close PRE-09. The next distinct unit is the authoritative credential issuance transaction, which must consume this resolver output and recheck actor authority and source revisions inside the commit boundary while writing through the existing V493 Character ledger. Browser/IndexedDB manual E2E is not claimed.

## PRE-09/V523-02 — Authoritative Qualification Credential Issuance

- V523-02 is closed as the authoritative credential issuance transaction. It consumes the V523-01 read-only evidence resolver and writes only through the existing V493 Character-owned credential ledger; no parallel credential store is introduced.
- The request accepts identity/version selectors only, never an evidence snapshot. Evidence is resolved from the current Character/World stores and revalidated inside `executeAuthoritativeMutation` before mutation. The living protagonist is the explicit issuing actor; the trusted institution/issuer remains independently resolved from V520.
- The service binds the command to the initial world version, checks actor identity and world time again at the commit boundary, rejects conflicting request-ID reuse, preserves durable idempotency, and verifies the final Character credential ledger after both first execution and cached-command replay.
- The evidence chain reuses exact Profession skill-node/Character skill evidence, V511 Course completion receipts and practical attendance intervals, V522 Book-study receipts plus RES-06 physical binding history, V521 passed assessment, V520 current issuer accreditation, and V493 prerequisite credentials. Missing evidence remains UNKNOWN; insufficient materialized evidence remains BLOCKED; inconsistent provenance remains CONFLICT.
- Files: `services/professionQualificationCredentialService.ts`; `tests/v523-profession-qualification-credential-issuance.test.mjs`; report `PRE_V20_72_PRE09_QUALIFICATION_CREDENTIAL_ISSUANCE_V523_02.md`; package and CI wiring. PRE-09 runtime unit index now records V523-02 as closed.
- Run #1276 / 52311535902, exact tested HEAD `fd132bc25a95d328119d024a32b1f42e8d80600e5c621bbbd595a3da84a4f2dd`: 163/163 successful steps, 0 failures, 0 skipped. Full TypeScript check, production build, V523-01/V523-02, V522, RES-06 and existing technique/NPC/dual-mode/transaction/persistence regression gates passed.
- Status: CLOSED / CI_VERIFIED for the issuance service boundary only. Player-facing issuance UI, credential revocation/renewal orchestration and browser/IndexedDB manual E2E remain unclaimed; PRE-09 is not closed. The next unit must integrate the issuance authority into the existing qualification workflow without bypassing assessment/issuer/evidence gates, and must not duplicate V493/V520/V521/V523 ledgers.


## PRE-09/V523-03 — Qualification Credential Issuance UI Integration

- V523-03 is closed: the existing Profession Qualification Assessment history now invokes the authoritative V523-02 issuance service for the latest matching passed assessment only. It suppresses the action when an active credential already exists and surfaces authoritative BLOCKED/UNKNOWN/CONFLICT/failure outcomes.
- The panel submits identity/version selectors and fresh request/credential IDs only. Caller-supplied assessment reference IDs are explicitly not treated as qualification evidence. The service—not the UI—continues to enforce living-protagonist issuer authority, fresh evidence resolution, commit-boundary revalidation, and Character-owned V493 credential-ledger readback.
- Existing V521 assessment pass/fail and reviewer authority are preserved; no parallel credential or assessment store is introduced. No change is made to dual-mode behavior, character identity, or world-time advancement.
- Files: `components/ProfessionQualificationAssessmentPanel.tsx`; `tests/v523-profession-qualification-credential-issuance-ui.test.mjs`; report `PRE_V20_72_PRE09_QUALIFICATION_CREDENTIAL_ISSUANCE_UI_V523_03.md`; package/CI wiring. Runtime contract checks prevent stale-assessment issuance and direct Character-store writes from the panel.
- Run #1278 / 52317675032, exact tested HEAD `2d605bf85fd3adbcd2618e26db60114892e54a129eae36af515b03c518f25052`: 164/164 steps passed, 0 failures, 0 skipped. Full TypeScript check, production build, and configured PRE-01—PRE-12, V523/V522/RES-06, dual-mode, NPC, transaction/archive/persistence regression gates passed.
- Status: CLOSED / CI_VERIFIED for the UI integration only. Browser/IndexedDB manual E2E is not claimed; credential revocation/renewal lifecycle remains open; PRE-09 and the V20.72.0-preparatory stage remain open.

## 4. PRE-05/R2 增补：女性专属装备槽位约束（2026-12-29）

本节与 `PRE_V20_72_PRE05_FEMALE_ONLY_ELIGIBILITY_COVERAGE_AUDIT.md` 的 PRE-05/R2 对应，是既有 PRE-05 单元的验收约束补充，不另建重复工程单元。

- **已由现有代码证明**：女性专属物品使用门禁、双修功法/技能的女性与女性 NPC 学习/访问门禁、专属双修场景上下文；情爱内衣 `LINGERIE` 与情爱丝袜 `STOCKINGS` 是两个独立女性专属装备栏定义，只有女性人物允许在角色装备状态中定义这两个键；非女性人物（包括非女性主角）的两个键必须结构性不存在。装备执行的女性 NPC 与魅力值 >= 70 门槛是另一条独立资格规则；所有权转移与使用资格分离。
- **不得改变的既有机制**：女性人物的槽位定义与魅力门槛是不同规则；魅力低于 70 时权威装备事务拒绝。不得把槽位是否存在描述成界面可见性，不得把结构性不存在弱化为隐藏 UI 或禁用按钮，也不得把“女性 NPC”放宽为“所有女性角色”。
- **历史时点缺口（已由 PRE-05/R6 闭合确认取代）**：当时发现 `Character.equipment` 类型允许任意槽位键；后续 V525-01/V526-01 已补齐结构性槽位不变量与全生命周期读回，Run #1342 全量验证通过。此处保留历史审计记录，不再作为当前未闭合项。
- **PRE-05/R2 历史下一动作（已完成）**：上述角色初始化、Store 写入、SaveBundle、水合、导入、Undo、runtime snapshot 与能力交互边界已由 V525-01/V526-01 覆盖；非女性角色两个槽位键（包括 null own key）必须不存在。
- **工程单元管理**：归入既有 PRE-05，不新建另一个“女性装备栏限制”PRE 单元；V411 继续作为 femaleOnly 物品资格/所有权测试，V525-01 负责结构性槽位不变量，V526-01 负责女性专属能力授课交互门禁。



## PRE-05/R3 — 关键语义纠正：女性专属装备栏必须在非女性角色状态中不存在（2026-12-29）

本条为项目所有者明确纠正后的规范性验收要求，优先于此前将该要求描述成“仅对女性 NPC 显示”的不准确表述。

- 情爱内衣 `LINGERIE`、情爱丝袜 `STOCKINGS` 是两个女性专属的装备栏定义；**只有女性人物才允许在其角色装备状态中定义这两个栏位**。
- 对任何非女性人物（包括非女性主角），两个栏位键必须在角色状态结构中完全不存在。不得初始化、创建、写入、持久化、恢复、水合、导入或通过 Undo、runtime snapshot、直接 Store 写入重新注入。
- UI 不显示、按钮禁用、字段值为 `null`，均不等于装备栏不存在；验收必须检查角色权威状态中的键是否存在，并检查序列化和恢复后的状态。
- 装备栏存在性、物品装备资格、魅力值门槛、主角身份限制是不同规则，必须分别建模、分别测试。当前代码的主角排除与魅力 >= 70 装备门槛仍须先追溯原有设计意图并保持，不得借修复装备栏结构之名擅自改变。
- PRE-05 闭合测试必须逐个覆盖女性人物、非女性 NPC、非女性主角，并检查初始化、直接写入、SaveBundle、旧档水合、导入、Undo、runtime snapshot、保存恢复等边界；对非女性人物执行 own-key/property-existence 断言，`null` 键也判定失败。UI 测试只能作为补充，不能代替状态结构验证。
- 历史时点记录：当时仅修正工程定义和验收文本；后续已按该要求追踪完整生命周期并由 V525-01/V526-01 完成最小事务安全修复，Run #1342 通过。

该要求属于既有 PRE-05，不另建重复工程单元。

**术语纠错声明：** 此后 PRE-05 不得将该要求写作“非女性人物不显示装备栏”。正确表述只能是：“非女性人物的角色装备状态中，`LINGERIE` 与 `STOCKINGS` 两个栏位键必须不存在；即使值为 `null` 也不合格。”


## PRE-05/V525-01 — 结构性装备栏不变量（2026-12-29）

- 单元编号：`PRE-05/STRUCT-SLOT-01`；唯一版本标识 V525-01。V523 已用于 PRE-09 资格证据/签发子单元，故 PRE-05 测试与 CI 命名统一为 V525-01，避免编号重叠。
- 新增唯一规则 `domain/characterEquipmentSlotRules.ts`；非女性角色的 `LINGERIE` 与 `STOCKINGS` 两个键必须不存在，null own key 同样失败。此为角色状态结构约束，不是 UI 显示约束。
- 写入/恢复边界：角色 Store 归一化、ECS add/update、ECS 序列化/反序列化、SaveBundle character ECS 预检、Undo TurnSnapshot shape validation。
- 对非法历史载荷采取 fail-closed，不自动删除装备物品、不改写背包/转移/交易所有权；原有女性 NPC/魅力 >= 70/非主角装备资格逻辑保持不变。
- 专项测试 `tests/v525-pre05-female-only-slot-structural-invariant.test.mjs`、npm script 与 PRE CI step 已提交。状态 CLOSED / CI_VERIFIED（与 V526-01 共同验收）；Run #1342 全量 169/169 通过。
- 该单元不重复 V411 的 femaleOnly item-use/transfer 功能。其后续水合、SaveBundle、Undo、导入及能力/场景选项矩阵已由 V526-01 与 Run #1342 闭合；PRE-05 当前状态以 R6 为准。
- 详细报告：`PRE_V20_72_PRE05_STRUCTURAL_SLOT_INVARIANT_V525_01.md`。


## PRE-05/R5 — 真实水合与能力授课访问边界（2026-12-29）

- V525-01 真实 Zustand 水合集成测试：调用 CharacterStore 自定义 IndexedDB storage adapter 的 `getItem`，以恶意男性角色 `LINGERIE: null` 存档验证 fail-closed，并断言原 ECS 映射不变；测试并入 V525 专项命令。
- V526-01 修复 `teachAbility` 的授课者访问缺口：旧档/导入若注入男性女性专属能力记录，不能再以该记录发起技能传授；命令 preflight 与 mutate 两处均执行访问门禁。接收者资格校验、关系门槛、时间推进和原命令事务保持。
- V526-01 独立测试 `tests/v526-pre05-female-only-ability-teaching-gate.test.mjs` 已接入 `npm test` 与 PRE workflow。
- 去重边界固定：V411=女性专属物品资格与所有权转移标记；V525-01=角色装备栏结构存在性与持久化/恢复门禁；V526-01=女性专属能力的授课者交互资格。不得为这些同一目标另建平行工程单元。
- 历史时点状态：当时最新 HEAD 的 CI 尚待完成；该状态已由后续 PRE-05/R6 与 Run #1342 闭合确认取代。


## PRE-05/R6 — 闭合确认（2026-12-29）

- R6 闭合时实际源代码 HEAD：`034cc837694f8988a179e3aeb93138dcf78d6d5b1e5b2da9c171d40e24cdb459`；该 SHA 与 pushed_at 是闭合时历史检查点，不代表当前分支 HEAD。
- GitHub Actions Run #1342（52348719305）在该 HEAD 完成 169/169 步骤，零失败、零取消；TypeScript 与生产构建通过。
- 同一工作流已实际执行并通过 V367 CharacterStore IndexedDB 水合、V525-01 结构规则、V372 TurnTransaction Undo 恢复/重试、V526-01 女性专属能力/物品 UI 交互门禁。
- V411、V525-01、V526-01 单元边界及编号已固定；PRE-05 CLOSED。不得把本次结构槽位规则再命名成“UI不显示”或另建重复单元。
- 详细审计闭合记录：PRE_V20_72_PRE05_FEMALE_ONLY_ELIGIBILITY_COVERAGE_AUDIT.md；工程验收报告：PRE_V20_72_PRE05_STRUCTURAL_SLOT_INVARIANT_V525_01.md。


## 45. PRE-11/V529-01 — 1-year / 10-year production WorldTick integration (2026-12-29)

- Unit: `PRE-11/V529-01`. This is a distinct long-span integration acceptance unit; it does not duplicate V500 planning, V501 sequential execution or V503 TurnTransaction rollback.
- Production paths exercised: `handleStoryCruiseAction`, `executeStoryCruiseTickPlan`, `advanceTimeAndWorld`, `advanceTimeAndWorldCore`. Deterministic adapters isolate AI narrative, the outer command/transaction wrapper, archive repository and external NPC action services.
- Run #1357 / commit `3a08ecbbcf36d5a463e7d85ee39132885bc26cf4df79c4f368eeaf73c7bed81e`: full workflow **172/172 success, 0 failures, 0 skipped**; V529-01 step 136 passed.
- 360-day run: 360 daily production WorldTick entries; character salary/passive-income and employer debit reconciled; cultivation EP increased; authoritative RelationEdge matched Character affinity; one archive-adapter enqueue and one cruise transaction lifecycle.
- 3,600-day run: 3,600 daily production WorldTick entries; 120 monthly salary periods reconciled across protagonist/NPC/employer; passive income and cultivation EP progressed; RelationEdge readback matched the Character projection. Female affinity reached its existing cap of 100.
- Explicit non-claims at the V529-01 baseline: that original fixture had no due NPC work/social/practice/insight/book-study tasks. Later units extend the same long-span integration with production work attendance (V529-02), owned-book study (V529-03), insight (V529-04) and practice (V529-05). The consolidated test still uses deterministic outer Store/ECS, transaction and archive adapters; AI profile calls remain 0. V503 separately covers real TurnTransaction rollback. Browser/IndexedDB archive persistence and per-year narrative/world-state interleaving remain open.
- Calendar boundary: the cruise uses 360 days/game-year, while `CHARACTER_PROFILE_POLICY_V1.annualPeriodHours` remains 365×24. Therefore this run produced 0 annual summaries at 360 days, 9 annual summaries and 0 decade summaries at 3,600 days. V332 verifies decade summaries at 10×365 days. V529-01 deliberately does not change either mature policy; reconciliation is a separate PRE-11 decision.
- Status: **CLOSED / CI_VERIFIED for V529-01 only**. PRE-11 remains **OPEN** for real NPC task execution, calendar/summary policy resolution, archive/browser restore and long-run recovery evidence.


## 46. PRE-09/RES-07-A—F — Physical Profession Tool evidence chain (2026-12-29)

- **RES-07-A — typed binding ledger:** portable physical Tool item instances are pinned to exact active Tool and Profession Definition versions, bind-time Tool kind/lifecycle facts, item fingerprint, actor and world hour. Workstation/software Tool kinds remain UNKNOWN until separate Facility/license evidence exists.
- **RES-07-B — persistence:** the append-only ledger is in WorldStore, SaveBundle, TurnSnapshot and TurnTransaction rollback. New snapshots restore the exact ledger; pre-RES-07 snapshots remain compatible and restore an empty ledger. Null/missing dependencies fail closed.
- **RES-07-C — authoritative mutation:** bind/unbind uses the existing authoritative item command/TurnTransaction, living stable Character identity, unique ownership, revision CAS, transaction-time re-read and readback. Permanent cleanup, sale and crafting consumption are blocked while bound; transfer/recycle preserve the same physical item and binding history.
- **RES-07-D — Course evidence:** requiredToolIds resolve from the exact Tool catalog, binding ledger and global inventory ownership graph. Missing evidence is UNKNOWN; another Character's item is BLOCKED; applicant-owned exact bound item can satisfy enrollment.
- **RES-07-E — player UI:** the existing Profession Resource Library exposes binding/unbinding for active portable Tool definitions and already-owned SPECIAL/SPECIAL_EQUIPMENT instances; it does not create, duplicate, move or consume items.
- **RES-07-F — Job Profile candidate gate:** requiredToolIds use the same exact binding/inventory evidence in candidate eligibility and commit-time hire revalidation.
- **Acceptance:** Run #1396 / `52407873783`, source HEAD `4acfc91073eb188f45aad26667d7419b69bbe95df581086cf99f237f5285c30f`, **176/176 successful steps, 0 failures, 0 skipped**. V492 covers RES-07-F; V514-03 covers RES-07-D; dedicated RES-07-A/B/C/E gates all passed.
- **Boundary:** RES-07-A—F are CLOSED / CI_VERIFIED, but PRE-09 and the pre-V20.72.0 preparatory stage are not closed. NPC autonomous Tool acquisition/binding and NPC job-search/application evidence handoff remain open. Facility blueprints are not physical instances; Facility instance/access must wait for V20.74 Spatial Graph. Browser/IndexedDB manual E2E and long-span cross-system recovery remain open.

## 47. PRE-11/V529-02 — Production NPC work-attendance service over long-span cruise (2026-12-29)

- Unit: `PRE-11/V529-02`; extends V529-01 without duplicating cruise orchestration, V344 single-shift rules or V345 transaction regressions.
- The integration test now loads the production `services/abilityService.ts` and exercises `executeNpcWorkShiftDuringWorldTick` through production `handleStoryCruiseAction` → daily WorldTick. It no longer stubs NPC work attendance.
- 360-day run: 360 daily service invocations and 360 unique attendance receipts. 3,600-day run: 3,600 daily service invocations and 3,600 unique attendance receipts. Every receipt is backed by a distinct shift identity and timeline/NPC-memory readback.
- Attendance is strictly evidence of being present at the scheduled workplace. It does not imply production output, service delivery, contribution hours, sales or wage settlement; the existing monthly payroll path remains separate.
- Run #1400 / `52417597682`, commit `95208fa168ebb8d662c78a295e97fb8d005aa51afc759e3960448ed87619b8f5`: **176/176 steps successful, 0 failures, 0 skipped**.
- **Status: V529-02 CLOSED / CI_VERIFIED.** PRE-11 remains OPEN: NPC autonomous job search/application, social/practice/insight/book-study execution, AI profile consolidation, real IndexedDB/browser archive recovery and long-run transaction recovery are not closed by this unit.
- **Calendar semantics audit:** Story Cruise/GameScreen explicitly use a simplified 360-day game-calendar year; lifespan progression and `CHARACTER_PROFILE_POLICY_V1` explicitly use a 365-day framework year. Thus 3,600 days are ten game-calendar years but only nine complete framework-year periods (9 annual / 0 decade summaries); V332 verifies the 365-day decade at 3,650 days. This is an existing dual convention, not a confirmed defect. Do not change either policy or migrate timeline cursors without an explicit requirement; a game-calendar decade summary would need its own distinct type.
- Detailed report: `PRE_V20_72_PRE11_NPC_WORK_ATTENDANCE_LONGSPAN_V529_02.md`.


## 48. PRE-09/RES-07-G — NPC Job Search/Application physical Tool evidence handoff (2026-12-29)

- Unit identity: `PRE-09/RES-07-G`. This extends RES-07-F; it does not create another Tool ledger, ownership model or Job Profile evaluator.
- NPC job discovery now supplies the candidate's current bag/equipment plus the global player/NPC/system inventory and all Character equipment snapshots, exact active Tool catalog and RES-07 binding ledger to the existing `inspectProfessionJobProfileCandidateEligibilityV1` gate.
- A missing binding, missing item snapshot or absent Tool catalog remains UNKNOWN. A bound item owned by another Character does not satisfy the candidate. Only the applicant's exact fingerprint-matching bound portable Tool can satisfy the requirement.
- NPC application submission re-runs the same inventory-aware job discovery inside the authoritative mutation preflight and requires the exact faction/opening/skill tuple to remain eligible. The previous weaker direct evaluator call (which omitted Tool evidence) is removed, preventing search/application drift.
- Existing NPC application semantics are preserved: application records intent only; no vacancy reservation, fee, membership or employment is created.
- Dedicated additions to the existing V492 test cover missing evidence, other-owner evidence and applicant-owned physical Tool evidence. No duplicate test runner is introduced; the existing V492 npm/CI step is extended to compile and execute the domain search gate.
- **Status: CLOSED / CI_VERIFIED for RES-07-G.** Run #1416 / `52452976415`, source HEAD `acbb291ed5996c24fe97698ced60d470bb7727cf87c1e72ff59da40454ebccbc`, step 116 PASS; full workflow **176/176 successful, 0 failures, 0 skipped**. Facility access and non-portable workstation/software Tool kinds remain UNKNOWN pending the later physical Facility/Spatial Graph and license evidence models. Autonomous NPC Tool acquisition/binding remains a separate future unit.


## 49. PRE-09/RES-08-A — Facility blueprint cannot substitute for Character access evidence (2026-12-29)

- Unit identity: `PRE-09/RES-08-A`; distinct from V482/V483 blueprint catalog/persistence and RES-07 physical portable Tool binding.
- Course Offering enrollment now fails closed with `UNKNOWN / FACILITY_ACCESS_EVIDENCE_NOT_MATERIALIZED` whenever the persisted Offering contains one or more Facility blueprint IDs. A malformed/missing Facility reference array also remains UNKNOWN.
- The check occurs before authoritative command submission, so no enrollment, course state mutation or evidence receipt is written.
- The existing no-facility/remote Offering path remains unchanged. This is not a physical Facility implementation and does not fabricate a building, location, owner, operator, availability or access right.
- The V514-03 service test injects a blueprint-only Facility reference into an existing Offering, verifies UNKNOWN and verifies the command count is unchanged, then restores the original state and continues the existing positive course lifecycle tests.
- **Status: CLOSED / CI_VERIFIED for RES-08-A fail-closed enrollment guard.** Run #1416 / `52452976415`, source HEAD `acbb291ed5996c24fe97698ced60d470bb7727cf87c1e72ff59da40454ebccbc`, step 143 PASS; full workflow **176/176 successful, 0 failures, 0 skipped**. This does not provide positive Facility evidence: physical Facility instances and Character-bound access evidence remain deferred to the V20.74 Spatial Graph dependency.


## 50. PRE-11/V529-03 — Production NPC owned-book study in long-span Cruise (2026-12-29)

- Unit: `PRE-11/V529-03`; extends V529-01/02 and does not duplicate V340/V342 NPC book-study rule/executor tests.
- The existing 1-year/10-year Cruise integration fixture now carries one already-owned ordinary technique book in the NPC's authoritative Character inventory and executes the production book-study path through production actionHandler, WorldTick task scheduling/runtime transitions and `executeNpcBookStudyDuringWorldTick`.
- 360-day and 3,600-day runs each perform exactly one production book-study execution and complete one corresponding WorldTick task. The learned ability's `sourceBookIds` and `learningSources` both point to the exact book instance; one NPC learning memory is read back; the original physical book remains in the NPC inventory.
- The integration now executes the production `enqueueWorldScheduledTask`, `processWorldTickRuntime` and `transitionReadyWorldScheduledTask` rules rather than a no-op task scheduler. Deterministic Store/ECS, outer transaction and archive adapters remain explicit test boundaries.
- Existing V529-02 work attendance, salary/passive-income, cultivation and relationship assertions remain in the same long-span test.
- Run #1416 / `52452976415`, commit `acbb291ed5996c24fe97698ced60d470bb7727cf87c1e72ff59da40454ebccbc`: **176/176 successful, 0 failures, 0 skipped**; step 136 PASS.
- **Status: CLOSED / CI_VERIFIED for V529-03 only.** PRE-11 remains OPEN for NPC insight/practice/social service execution, autonomous job search/application, AI profile consolidation and real browser/IndexedDB archive recovery.
- Detailed report: `PRE_V20_72_PRE11_NPC_BOOK_STUDY_LONGSPAN_V529_03.md`.


## 51. PRE-11/V529-05 — Production NPC practice in long-span Cruise (2026-12-29)

- Unit: `PRE-11/V529-05`; extends V529-01/02/03/04 without duplicating V337 practice rules/task lifecycle or V339 scheduler boundary tests.
- The existing 360-day and 3,600-day Cruise integration now loads the production `executeNpcPracticeDuringWorldTick` service. A male NPC starts with one already-known, ordinary V2 main-heart method that is inactive and trainable; the real scheduler must select the practice goal, enqueue a stable task, and atomically activate/progress that same ability.
- The test checks unique task IDs, production result readback, one `memory:npc-practice` receipt per action, active-method identity, nonzero progression, and unchanged cultivation/spirit EP inside the practice command. Passive WorldTick EP growth remains separate.
- No production practice cadence, NPC goal-priority, female-only/dual-cultivation, or player training rule is changed. The practice NPC fixture is separate from the insight, work and book-study actors.
- Existing `test:pre11-real-worldtick-cruise` runner is extended; no duplicate test runner.
- **Status: IMPLEMENTED / CI_PENDING.** PRE-11 remains OPEN for social encounter execution, autonomous job search/application, AI profile consolidation and real browser/IndexedDB archive recovery.
- Detailed report: `PRE_V20_72_PRE11_NPC_PRACTICE_LONGSPAN_V529_05.md`.


## 52. PRE-11/V529-04 — Category-derived mental combat-channel validation correction (2026-12-29)

- Run #1429 confirms the original ability-reference snapshot mismatch is gone: the production insight execution passed the prior `damageMode` failure and reached the final definition-channel assertion.
- The remaining assertion failure was test-only: `spirit_technique/精神攻击` intentionally has no legacy `damageMode`; its canonical `mental` channel comes from category/subcategory. The assertion now mirrors this existing canonical projection rather than misclassifying the candidate as utility.
- V390 separately verifies physical and elemental-energy channel-only records plus category-derived mental channel. Production candidate order and combat rules remain unchanged.
- **Status: IMPLEMENTED / CI_PENDING.** Full workflow rerun required; no closure claimed.


## 53. PRE-11/V529-06 — Production neutral NPC social encounters in long-span Cruise (2026-12-29)

- Unit: `PRE-11/V529-06`; extends V529-01—05 and does not duplicate V339 scheduler-boundary or generic relationship-store tests.
- The same 360-day and 3,600-day production Cruise/WorldTick integration now includes two co-located male NPCs, one with an explicit active socialize goal. It executes the production same-city candidate resolver and `executeNpcSocialEncounterDuringWorldTick` service once per daily Tick.
- The relationship adapter mirrors the existing `markCharactersAsMet` contract: create bilateral zero-affinity Character projections and set only `RelationEdge.met=true`; production social execution then appends bilateral timeline events and NPC memories.
- Acceptance requires one unique actor/target/day encounter, two timeline receipts and two memories per day; empty relationship tags, zero directed affinity and no relationship-label projection. No dialogue, romance, affinity increase or mode-specific interaction is fabricated.
- **Status: CI_VERIFIED for V529-06.** Run #1436 (`52510924651`) later hit the 60-minute job timeout in a subsequent regression step, but the PRE-11/V529-01—06 integration step itself completed and printed all six PASS markers before cancellation. V530-01 extends the gate to 120 minutes; V530-02/03 source and integration assertions are pending the latest full run.
- Detailed report: `PRE_V20_72_PRE11_NPC_SOCIAL_LONGSPAN_V529_06.md`.


## 54. PRE-stage/V530-01 — Full regression workflow execution budget (2026-12-30)

- Unit: `PRE-stage/V530-01`; configuration-only CI reliability change; no game rule, simulation budget, scheduler LOD, or test semantics are altered.
- Run #1436 (`52510924651`) reached the end of the PRE-11/V529-01—06 integration test and printed all six PASS markers, then was cancelled by the 60-minute job timeout during a later regression step. This is a workflow wall-clock cutoff, not a failed V529 test.
- `.github/workflows/verify-pre-01-02-technique.yml` now allows 120 minutes for the existing ordered regression matrix. The workflow remains one authoritative gate; no test steps were deleted or duplicated to manufacture a green result.
- **Status: IMPLEMENTED / CI_PENDING.** Run #1437 (`52648214358`) is the first run using the 120-minute limit; Run #1439 (`52650123516`) is queued for the V530-02 source/test changes. No full-workflow success is claimed yet.

## 55. PRE-11/V530-02 — Long-cruise AI profile consolidation readback (2026-12-30)

- Unit: `PRE-11/V530-02`; extends the existing `pre11-real-worldtick-cruise` integration fixture. It does not create a second cruise runner or duplicate V529-01—06.
- Production `actionHandler.updateCharacterInfo` now has an explicit static dependency on `storyArchiveRepository` instead of resolving the module dynamically for every profile refresh. The service boundary is unchanged: it still reads at most eight archived CharacterId-indexed scenes, uses the existing timeline/summary/memory evidence bounds, asks AI only for a candidate profile, writes through `updateCharacterAuthoritatively`, and verifies Character Store readback. The change also makes the repository adapter observable by the existing CJS integration harness; its prior dynamic import bypassed the harness `Module._load` stub and silently returned before AI profile generation in that test environment.
- The 3,600-day production Cruise integration now requires at least one AI profile call and a positive, persisted protagonist `lastProfileUpdateAtHours`, and logs the number of characters with profile-update cursors. The 360/365-day annual/decade summary cadence is intentionally not changed in this unit; that remains an explicit separate PRE-11 policy decision.
- **Status: IMPLEMENTED / CI_PENDING.** Latest source HEAD `b867778ad4515e43223ae89834635b6c12ab40176e36534b96fa597271096e92`; queued Run #1439 (`52650123516`). The PRE-11 stage remains OPEN.


## 56. PRE-11/V530-03 — Calendar-aligned annual/decade summary cadence (2026-12-30)

- Unit: `PRE-11/V530-03`; extends the existing V332 timeline rules test and PRE-11 long-cruise integration. No second calendar, timeline store, or Cruise runner is created.
- `GAME_CALENDAR_RULESET_V1` is now the single authority for the simplified game calendar: 24 hours/day, 30 days/month, 360 days/year. `StoryCruiseRules`, GameScreen conversion and monthly NPC refresh consume it.
- New CharacterActivityTimeline records persist `annualPeriodHours = 360 × 24`. Existing saved timeline records that lack the optional field retain the legacy `365 × 24` period when normalized; existing cursors and summaries are not rewritten. Explicit malformed period values fail closed.
- Annual/decade summary generation, per-tick summary budget accounting and AI profile-due checks use the timeline's persisted cadence. PRE-11 fixtures now initialize runtime extensions at world hour zero, matching the production CharacterStore projection path, and distinguish annual rows from decade rows in their counts.
- Acceptance: V332 separately checks new 360-day timelines and legacy 365-day fallback. PRE-11 asserts one annual summary after 360 days, and ten annual plus one decade summary after 3,600 days. Age-in-days, lifespan, salary/payroll, passive income, LOD and daily tick limits are unchanged.
- **Status: IMPLEMENTED / CI_VERIFIED at HEAD `44c71862…`.** Run #1447 (`52660006928`) passed the complete PRE workflow, including the 360/3,600-day annual/decade assertions, V332 compatibility, and V372 transaction integration. This closes the automated calendar cadence regression only; browser archive recovery remains open.

## 57. PRE-11/V530-03-FIX01 — Calendar dependency integration harness and CI coverage (2026-12-30)

- Run #1444 (52655491693) passed typecheck, production build, V525-01 and V367 hydration checks, then failed at V372 because that test transpiles storyCruiseRules.ts directly but did not load its newly introduced gameClockRules.ts dependency. This is an integration-harness dependency-loading defect, not a failure in Cruise production logic or the PRE-05 slot invariant.
- The V372 harness now transpiles and loads the actual gameClockRules.ts module first, then injects its exports only for the direct-transpiled storyCruiseRules.ts module compilation. The test asserts the loaded production calendar has 360 days/year; the actual production module is not replaced with a fake constant.
- The authoritative PRE workflow now explicitly runs the existing V332 timeline test after V372, and path filters include the calendar/timeline/policy sources and V332 test. This makes legacy 365-day compatibility and new 360-day cadence assertions part of the same PRE regression gate.
- No gameplay rule, time advancement, Cruise slicing, save migration or historical timeline cursor is modified in this fix.
- **Status: IMPLEMENTED / CI_PENDING.** Run #1444 failure root cause is reproduced from its job log. The fix must pass a new full PRE workflow before V530-03 or this harness correction can be marked CI_VERIFIED.


## 58. PRE-10/V530-04 — Real interview-accepted hire integration and NFKC binding fix (2026-12-30)

- V530-04 extends the existing V433 A/B/C integration test; no duplicate interview or hiring harness.
- Run #1445 (`52658351778`) proved the real `professionalService.hireCharacterToFaction` was reached, but it rejected a legitimate accepted offer because submitted text had been NFKC-normalized while the stored public job description retained full-width punctuation.
- The hire service now normalizes the authoritative opening title/description through one shared content-policy helper in both initial preflight and final `beforeExecute` revalidation. The source fix does not relax text policy or any salary/skill/opening/grade/payroll constraint.
- The test explicitly asserts that the fixture description exercises NFKC normalization, then checks the real active contract, accepted annual salary, single vacancy decrement, unchanged B-layer membership/enrollment, and no premature salary debit.
- **Status: IMPLEMENTED / CI_VERIFIED at HEAD `44c71862…`.** Run #1447 (`52660006928`) passed the full workflow after both initial preflight and final authoritative `beforeExecute` revalidation were switched to the shared NFKC normalizer. Browser interview/hire interruption and recovery acceptance remain open.


## 59. PRE-11/V531-03 — NPC regression gate dependency-path closure (2026-12-30)

- Unit: `PRE-11/V531-03`; CI trigger coverage only. No production game rules, NPC behavior, employment semantics, or world simulation budget is changed.
- Source audit found that the V531-01/02 gates directly depend on shared profession/content/territory rules and inventory/game stores. The workflow path filter now explicitly includes `domain/worldContentPolicy.ts`, `domain/worldTerritory.ts`, `stores/useGameStore.ts`, `stores/useInventoryStore.ts`, `stores/useCharacterInventoryStore.ts`, and `stores/useSystemInventoryStore.ts`, in addition to the already tracked NPC services/rules and Character/World stores.
- V531-01/02 behavior gates passed on Run #1454 (steps 60—62 and 141—144). This path-filter correction is a separate CI reliability unit; its trigger behavior will be verified by the next complete workflow on the resulting HEAD.
- **Status: IMPLEMENTED / CI_PENDING.** The PRE-11 runtime remains OPEN for browser/IndexedDB archive recovery, long-cruise interruption/retry/replay and cross-system acceptance.


## 60. PRE-09/V532-01 — Profession uniqueness policy candidate gate (2026-12-30)

- V467/V468/V470/V473 validate and edit `ProfessionDefinitionV1.uniquenessPolicy` (`world-unique` / `protagonist-only`) and bind `uniqueAbilityDefinitionIds` to skill-tree nodes, but prior candidate eligibility and hiring call paths did not consume this policy.
- Added `domain/professionUniquenessRules.ts`, a shared pure rule evaluating the exact profession definition against stable CharacterIds, skills/abilities, profession contracts and career progression records. Missing/ambiguous identity or an unpinned legacy contract with the same profession identity fails closed.
- Bound Job Profile eligibility now enforces world-unique and protagonist-only ownership. Legacy unbound vacancies matching a unique profession title or its unique-ability skill category/subcategory are blocked until pinned to an exact Job Profile; ordinary legacy vacancies keep their previous behavior.
- NPC job discovery passes the complete Character set and protagonist CharacterId. `professionalService.hireCharacterToFaction` uses the same gate for initial and authoritative `beforeExecute` revalidation.
- Added V532 candidate-gate tests for one-owner success, duplicate ability, duplicate profession contract/career ownership, protagonist-only denial, legacy unbound vacancy denial and fail-closed missing world identity.
- V532-01 测试夹具在 `d510fec...` 修正为递归物化 Job Profile 所需的全部技能前置节点，避免把不满足前置技能的候选误当成规则回归；生产门槛不变。
- **Status: IMPLEMENTED / CI_PENDING on active HEAD.** This closes the read-only candidate/hiring eligibility subunit only.


## 61. PRE-09/V532-02 — Global profession uniqueness transaction and persistence invariant (2026-12-30)

- The V532-01 candidate gate alone was not sufficient: direct ability acquisition, NPC generation, imported saves or Undo could otherwise bypass job discovery. The same pure `validateProfessionUniquenessAcrossWorldV1` rule is now enforced at the authoritative TurnTransaction commit boundary, after nested writes and before archive/persistence side effects.
- `applySnapshot` validates the restored character image against the restored (or current fallback) profession-definition library before any live store is replaced. Complete TurnSnapshot catalog bundles validate the same world-unique/protagonist-only ownership invariant; legacy snapshots without the catalog bundle are checked during restore against the current library.
- SaveBundle preflight now carries skills, abilities, profession contracts and career progression references through its normalized Character graph. It validates the main save and every historical snapshot; a legacy snapshot without its own profession library is checked against the main save's authoritative library.
- V372 real `turnTransaction` integration now proves a duplicate world-unique ability blocks commit and the failed transaction restores the exact pre-turn ECS image. V532-02 persistence tests cover valid single-owner snapshots, duplicate-owner rejection, protagonist-only rejection, main SaveBundle rejection and legacy Undo-history rejection.
- Repeatable profession definitions retain their prior behavior. The check uses stable CharacterIds, not names; ambiguous unpinned legacy profession contracts fail closed. No character, relationship, gender, dual-mode, economy or world-simulation behavior is otherwise changed.
- **Status: IMPLEMENTED / CI_PENDING on active HEAD.** Run #1461 must complete before the global uniqueness/persistence subunit is CI_ACCEPTED. PRE-09 remains OPEN pending active-branch browser/IndexedDB acceptance and remaining profession resource/qualification/course runtime closure.

## 62. PRE-07/V533 — Initial Faction Snapshot Cohort Graph Integrity（2026-12-30）

- V441 已建立 MemberCohort、UnitTemplate、UnitCohort；V444/V445 已覆盖物化和只读 roster。本单元不创建第二套 Cohort 模型。
- `createInitialFactionSnapshot` 现在要求完整 `worldCountries` 图谱，经既有 `validateFactionCohortWorldGraph` 校验后按稳定 FactionId 从权威图谱解析快照来源；FactionScreen 传入完整待提交 `next`。
- `templateToCountries` 在无地图区域与完整区域树两个分支返回前均验证完整 Cohort 图谱，阻断无效初始世界进入 Store。
- 扩展现有 V509/V510 测试夹具；校验空 Cohort 集合兼容、畸形 MemberCohort/UnitCohort 在快照锁定前 fail-closed；没有个体士兵 Character 生成或人口双计数。
- **Status: IMPLEMENTED / CI_PENDING on active HEAD `d510fec...` (Run #1461 step 179 pending).**

## 63. PRE-07/V534 — Cohort SaveBundle, History and Undo Restore Integrity（2026-12-30）

- 主 SaveBundle、每个历史 TurnSnapshot 的 preflight 均使用既有 Cohort 图谱验证器；Undo `applySnapshot` 在 ECS/Store 替换前先验证快照中的完整国家/势力图谱。
- 普通每 Tick TurnSnapshot 不扫描完整 Cohort 图谱，避免把重型全图验证引入每次常规事务；边界放在 SaveBundle/历史导入与 Undo 恢复。
- 新增 V534 专项测试；V525/V372 真实事务测试夹具对新增模块采用窄范围空世界 stub，不伪造 Cohort 规则行为；V534 专项测试执行真实验证器。
- **Status: IMPLEMENTED / CI_PENDING on active HEAD `d510fec...` (Run #1461 step 180 pending).**

## 64. PRE-STAGE/BROWSER-01 — Chromium IndexedDB Interrupted Turn Recovery（2026-12-30）

- 共享浏览器验收工作流使用 SHA-256 git checkout、Ubuntu 24.04 与固定 Playwright 1.55.0；不改应用依赖锁文件。
- 在真实 Chromium/Vite/App/IndexedDB 下创建生产 TurnTransaction，持久化 +24h GameStore 与 StoryArchive append，模拟页面中断后重载；验证恢复前时间、StoryArchive Cursor，删除未提交 segment 和 pending snapshot。
- 并行分支 Run #7 (`52738289838`) PASS；active branch re-run pending。
- **Status: BRANCH_RUNTIME_VERIFIED / ACTIVE_BRANCH_PENDING.**

## 65. PRE-STAGE/BROWSER-02 — Chromium SaveBundle Export/Import Round-Trip（2026-12-30）

- 真实浏览器触发 `exportFullSave` 下载 standalone current-format SaveBundle，使用生产 `validateSaveBundle` 校验，确认 `storyArchive.mode=embedded`。
- 改写并持久化不同 GameStore 时间后，以浏览器 `File` 调用 `importFullSave`，经过预导入备份、SaveBundle preflight、原子 key replacement 与归档激活；刷新后验证时间与归档 Cursor 回到导出值。
- 并行分支 Run #7 (`52738289838`) PASS；active branch re-run pending。
- **Status: BRANCH_RUNTIME_VERIFIED / ACTIVE_BRANCH_PENDING.**

## 66. PRE-10/V450—V466 命令注册守卫统一与当前 CI（2026-12-30）

- Run #1471/#1472 暴露了多个历史静态测试仍依赖 GameCommand 源码中的逗号连续排版；实际权威定义是 `GameCommandType` union 与 `GAME_COMMAND_TYPES` runtime whitelist 两个独立声明，V541 已把二者对齐，测试不应继续依赖旧格式。
- 新增共享测试 helper `tests/game-command-registration-assertions.mjs`，统一解析两处声明并按命令身份分别断言。V450/V451/V454/V455/V456/V459/V460/V461/V466 旧格式守卫已改用该 helper；没有改动生产命令处理、权限、事务、游戏机制或面试流程。
- Run #1474 通过 V450 后在 V451 发现第二处旧连续格式断言；当前 HEAD `f31ce9d...` 已统一修正全部已发现的 PRE-10 V450—V466 命令守卫。
- Run #1475（`52780218396`）steps 77—93 全部通过；完整 workflow 当前仍在 step 140 长跨度巡航测试，未宣称全量 CI 通过。
- 该修复只消除测试契约与真实源格式不一致的问题，不放宽 GameCommand runtime whitelist，也不改变任何权威写入边界。


## 67. 规划内容禁令与既有保护单元核对（2026-12-30）

- 重新核对《VN Simulator V20.72.0—V20.80.0 阶段详细内容扩展》第 55 页：禁止动物/兽类相关词汇与游戏内容；永久排除饥饿、必需进食及相关机制；饮品只能作为普通物品，饮用动作不得改变数值/状态；不得扩展食品、动物原料及相关制作/供应链；制作材料仅允许金属、矿石、纤维、棉、高科技合成布料、植物和花等非动物来源。
- 该要求已有既有实现，不新建重复单元：V235 `domain/worldContentPolicy.ts` 对动物/非人类/超自然/克苏鲁/重口等内容执行字符级与词汇扫描、NFKC/零宽字符规范化、结构化 payload 与动态字典键扫描、女性描述专用规则，并接入 AI provider、Character Store、ECS、ActionHandler 和旧档水合；V352 `tests/v352-no-food-no-stamina-policy.test.mjs` 验证无 `ConsumableDefinition`、`feedNpc`、`planConsumeItem`、`consumeItem`、`npcNeeds`、`staminaRestore`、`hungerRelief`、`fatigueRelief` 等生命需求/食物消费机制，并保留普通药品/通用消耗品分类。
- 不把“饮品可作为普通物品”误解为可新增食物生产链或状态增益；也不把普通饮用/物品使用扩展成饥饿、营养或体力系统。后续 V20.72—V20.80 新增产业/物品/职业/AI 生成/存档恢复时必须继续复用 V235/V352 的既有禁令，不建立第二套内容策略。


## 68. PRE-01 NPC 功法赋予入口审计闭合（2026-12-30）

逐条核对当前生产写入路径，不新增重复的生成门禁：

1. **世界模拟 NPC 批次**：`services/actionHandler.ts::processSimulationAction` 先对 `result.newNpcs` 调用 `canonicalizeGeneratedNpcTechniqueReferences`，并在 protagonist/world/NPC 任何写入之前检查整批 errors；V507 已有针对性测试。
2. **初始势力/模板快照成员**：`services/templateApplier.ts::applyConfirmedTemplateInternal` 先合并不可变定义快照，再分别 canonicalize faction snapshot members 和 template snapshot characters，失败时在 Character 写入前拒绝；V510 已有源码顺序守卫与兼容测试。
3. **普通模板 NPC**：`templateCharToPartial` 只生成基础身份/属性/修为，不生成 skills，因此没有 AI 自行授予功法的通道。
4. **剧情场景临时 NPC**：`_ensureCharacterExists` 先创建无技能占位；`_fleshOutNpcDetails` 调用 `genesisEngine.forgeCharacterWithRelationshipCandidates`。`CharacterSpark` schema 不含 skills，genesisEngine 只映射 profile/资质/修为字段，不授予技能/功法。
5. **开局无模板场景 NPC**：`startGame` 只创建无技能占位；人物关系由权威 pair writer 处理，不创建功法。

因此当前代码中的 NPC 功法生成入口已覆盖；未来新入口必须先接入 V507 canonical immutable-definition gate。不要为没有技能生成能力的 profile-only 路径重复建立空门禁。后续只保留模板数值平衡、特殊/普通战斗作用域、技能消费者完整性等实际验收项。


## 69. PRE-04/V538 — 完整场景快照读回守卫修正（2026-12-30）

- Run #1475 step 185 暴露的是静态守卫沿用旧源码表达式 `scene?.dualCultivationScene?.rulesetId === 'dual-cultivation-scene-v1'`；当前真实浏览器夹具已对完整快照执行 `JSON.stringify(scene?.dualCultivationScene) === JSON.stringify(expected.sceneSnapshot)`，不再使用旧表达式。
- 活动分支已提交 `6832a9a...`，只将 V538 测试守卫改为检查完整快照精确相等（包括 rulesetId、参与者、身份、功法、时长和所有快照字段），没有改生产代码或放宽规则。
- Run #28 真实 Chromium 的 V538 commit/reload readback 已通过；Run #52799040453 正在当前 HEAD 重新执行完整 PRE workflow。
- **Status: TEST_GUARD_FIXED / FULL_CI_PENDING。**

## 70. PRE-04/V542 — 生产双修场景点击确认端到端浏览器验收（2026-12-30）

- 该单元只连接现有 V496—V504 规则/结算/事务、V536—V539 归档/浏览器机制和生产 `DualCultivationSceneDialog`，不重建其中任何系统。
- 独立分支 `work/pre-v20.72-pre04-scene-e2e-r1` 的 HEAD `28bf01f...` 已通过真实 Chromium Run #52807334792。生产 Dialog 选择合规女性 NPC、默认主心法、一天（24 小时）并点击确认。
- Narrative mock 和独立状态卡 mock 均经真实 Provider 请求返回 200；narrative payload 先通过 canonical world policy、双模式 validator 和 legacy validator。
- 真实生产 `dispatchGameAction` 完成一次 24h world.advance、权威双修结算、TurnTransaction commit、StoryArchive segment/cursor commit；刷新后 live/archive 完整 `DualCultivationSceneSnapshot` 深比较一致。
- 主角与选定女性 NPC 的 cultivation EP 增长高于普通被动增长；男性 NPC 与没有合规双修功法的普通女性 NPC没有场景奖励；原 interaction target list 不变。
- 缺少可选语音配置只产生 presentation warning，不阻断已提交场景、世界推进、权威结算或归档。测试也通过 V543、V537、V540、V541、Chromium 中断恢复及 SaveBundle 导入/导出。
- 详细证据见 `docs/engineering/PRE_V20_72_PRE04_DUAL_CULTIVATION_SCENE_DISPATCH_E2E_V542.md`。
- **Status: CLOSED / REAL_CHROMIUM_CI_VERIFIED (Run #52807334792)。**

## 71. PRE-CORE/V543 — legacy narrative validator 精度修正（2026-12-30）

- Root cause: legacy `validatorService` 把多字短语 `天使` 的每个字符放进全局字符类，导致正常时间表达 `一天` 被拒；并把 `像/如/似` 作为无上下文全局禁词，误拒 `例如/比如/如期/如实/如果/似乎/相似`。
- 修正后，全局词汇和字符禁令委托给 canonical `findForbiddenWorldTerms`；保留历史 `神` 例外、`狸/仙/佛` 额外字符禁令；女性描述和比较词只在女性语境中调用 `findForbiddenFemaleDescriptionTerms`。双模式 validator 仍按实际目标姓名验证所有叙事字段，没有绕过或放宽任何规则。
- `tests/v543-legacy-validator-context-precision.test.mjs` 覆盖“一天”、非比较性“如果/如实/例如/如期/似乎/相似”、合法“眼神”，并确认“天使”、动物字符、女性比较和女性描述禁词仍拒绝。
- Run #52802645573（active HEAD `b92c035...`）的 PRE-CORE/V543 targeted test、V537/V540/V541 contract guards、真实 Chromium recovery 和 SaveBundle export/import 全部 PASS；当前 active HEAD `3f1e8ef...` 的完整 PRE workflow Run #52804700191 等待执行 V543 并做全量复验。
- 详细变更、根因、命令与边界见 `docs/engineering/PRE_V20_72_CORE_LEGACY_VALIDATOR_CONTEXT_PRECISION_V543.md`。
- **Status: IMPLEMENTED / TARGETED_BROWSER_CI_VERIFIED / FULL_PRE_CI_PENDING。**


## 72. PRE-04/V542 — 生产场景端到端闭合验收（2026-12-30）

- Run #52807334792 / `28bf01f...` 在真实 Chromium、Vite、IndexedDB 下通过；同一 workflow 的 V543、V537、V540、V541、interrupted-turn recovery、SaveBundle export/import 全部通过。
- 生产路径证据：Dialog 点击确认 → OpenAI-compatible narrative response → production `dispatchGameAction` → TurnTransaction story commit → 单次 24h `world.advance` → 权威双修 settlement → StoryArchive cursor/segment commit → browser reload 完整读回。
- 验收断言：单一合规女性参与者；scene snapshot duration=24h；protagonist 与选定女性 NPC 的 EP 有场景增量；male NPC 与 ordinary female NPC 没有场景奖励；交互目标列表不变；archive pendingSegments=0；live/archive snapshot 完全一致；刷新后 worldTime/worldVersion/cursor/EP 一致。
- 缺少可选语音配置只产生独立提示，已提交文本与世界推进照常完成，不影响交易或对话框关闭。
- **PRE-04: CLOSED。** 完整 PRE-01—PRE-12 阶段仍需完成其他单元与最终 release gate，不得由此单项通过推断阶段整体通过。


## 73. PRE-CORE/V544 — V335 fixture 对齐 V533 Cohort world graph（2026-12-30）

- Run #1484 的 V335 regression 在成功 snapshot fixture 未提供 `worldCountries` 时失败。V544 首次修复补齐 country→city→faction Cohort graph，并新增无 graph fail-closed 断言。
- Run #1485 进一步发现同一测试的第二处负向断言也遗漏 `worldCountries`：它只在 `input.faction.members` 写入“缺失成员”，但生产规则从完整 `worldCountries` 按 FactionId 读取权威 faction，故先拒绝缺 graph，而未进入成员身份解析。
- 第二次修复 `87d2948...` 在完整克隆图谱的权威 faction row 中设置 `members=['缺失成员']`，再执行 `无法唯一解析` 断言。此改动只校正测试夹具，保留 V533 生产 graph gate。
- Run #1495（SHA `87d2948...`）已排队验证第二次修复；未通过前不标记 V544 CI_VERIFIED。
- **Status: FIXTURE_CORRECTED / LATEST_FULL_CI_PENDING。** 不建立第二个 Cohort graph 单元。
## 74. PRE-12/V545 — NPC memory source transaction provenance（2026-12-30）

- 规划锚点：V20.72 目标数据流要求 NPC 运行只保留有界记忆摘要和证据引用，历史正文留在 append-only Archive Generation，按需通过来源引用取证；不把完整档案加载进每个 NPC/每轮推演。
- `NpcMemoryRecord.sourceTransactionId` 为新增可选字段；仅旧档可缺失。生产 WorldTick 的 economy/life-support/death 三种现有 memory 写入都要求同一个 active TurnTransaction ID，缺失时 fail-closed。
- `resolveNpcMemoryEvidenceV1` 区分 LEGACY_UNLINKED、ARCHIVE_LINKED、TRANSACTION_ONLY、SOURCE_PENDING、SOURCE_ROLLED_BACK、SOURCE_NOT_FOUND 与 SOURCE_INTEGRITY_CONFLICT；服务只读复用 StoryArchive TRANSACTION 索引、DomainEvent journal 和 TurnHistory，最大 500 条，返回 segment/hash/参与者/时间等引用元数据，不返回全文。
- 审计确认 `addNpcMemory` 的生产调用仅在 `services/actionHandler.ts` 的上述三处；没有遗漏另一个 NPC memory writer。NPC 记忆继续最多 200 条，source reference 不创建第二套 archive/memory store。
- V545 已接入 package aggregate、完整 PRE workflow final regression matrix 与 artifact。Run #1494 暴露 PRE-11 integration harness 的 `./turnTransaction` mock 缺少新增 getter；生产导出真实存在。Commit `7e6bffd` 已同步 mock getter，Run #1496 将验证。
- **Status: IMPLEMENTED / FULL_PRE_WORKFLOW_WIRED / LATEST_HEAD_CI_PENDING。** 这只关闭 PRE-12 的来源追溯子单元，不提前实现/宣称 V20.73 的完整六类记忆、认知层级、记忆生命周期与人生时间线。
## 75. PRE-10/V540 — applicant salary acceptance browser acceptance（2026-12-30）

- Run #63 / `52823356114` 在真实 Chromium/Vite/IndexedDB 下通过 V540 contract guard 与实际 UI click。浏览器日志确认薪酬报价与申请、岗位、轮次、结果指纹绑定；应聘者接受后 C 层仍 pending，没有提前创建成员/合同、扣减岗位名额、转移资金或推进世界时间。
- V540 与 V530-04 分工明确：V540 只写应聘者薪酬接受回执；V530-04 在 C 层授权后调用既有 `professionalService.hireCharacterToFaction` 创建正式合同。二者不合并成“接受薪酬即雇佣”。
- **Status: CLOSED / REAL_CHROMIUM_CI_VERIFIED (V540 slice only)。** PRE-10 与 PRE 阶段整体仍需 RELEASE_ACCEPTED。


## 76. PRE-08/V547 — Faction panel organization hierarchy readback（2026-12-31）

- V20.72 expansion pages 36–37 要求势力面板能看到上级分支、下属分支/子公司，以及层级关系与控制/股权关系的区别。V430 domain graph 与 V431 editor 已可配置；V547 补齐 Faction detail readback，不重建 editor 或 organization graph。
- `getFactionOrganizationOverviewV1` 复用 V430 graph validator 与 V506/V508 reference closure，按稳定 FactionId/CharacterId 返回 parent、direct children、explicit controllers 和 equity holders。invalid graph 返回 INVALID 且不展示部分关系；旧记录不自动迁移，返回 UNCONFIGURED。
- 新增 `FactionOrganizationOverviewPanel` 并挂载于现有 FactionScreen 详情页。地理登记位置单独呈现；parent 不推断控制权，majority equity 不推断管理权限。编辑仍由既有 FactionOrganizationEditor + `saveFactionOrganization` 负责。
- 新增 V547 domain/source test、package script、blocking workflow step 与 artifact report；另将生产 OverviewPanel 挂入现有 Chromium/IndexedDB recovery workflow 的独立 mount fixture，实际验证 parent/direct children、explicit control、equity 与 CharacterId readback。
- Browser Run #66 / `52833012431` 在真实 Chromium 下通过 V547 断言；Full PRE Run #1498 / `52833012483` 排队，触发 SHA `e197a53...`，将验证 V547 domain/source gate 与完整回归。
- **Status: IMPLEMENTED / REAL_CHROMIUM_CI_VERIFIED / FULL_PRE_CI_PENDING。** PRE-08 与 PRE 阶段仍未 RELEASE_ACCEPTED。


## 77. PRE-08/V431 — Authoritative organization structure editor (2026-12-31)

- V431 already existed in code as `FactionOrganizationEditor` and `saveFactionOrganization`; this report restores the missing per-unit traceability document, not a new editor implementation.
- The editor clones organization state locally and supports explicit node kind, parent FactionId, control mode/controllers and faction/character equity holders. Saving reuses `withOrganizationTransaction`, validates the complete graph and CharacterId equity references before WorldStore mutation, then verifies committed readback.
- The dedicated `test:v431-faction-organization-editor-persistence` gate checks editor fields, local clone isolation, omitted-vs-explicit structure semantics, validation-before-save and readback. Browser-level editor interaction remains a final acceptance item; V547 separately adds read-only organization hierarchy overview.
- **Status: IMPLEMENTED / FULL_PRE_WORKFLOW_GATE_WIRED / FINAL_CI_PENDING。**

## 78. PRE-09/V467—V532 与 RES-01—08 — profession/qualification/resource boundary reconciliation（2026-12-31）

- V20.72 expansion pages 39–41 的预备工程范围逐项映射到现有职业定义库、Job Profile、资格/课程/讲师、Book/Tool/Facility Blueprint、NPC 求职/雇佣证据和唯一职业身份 gate；职业身份、技能类别、修炼阶位、生活职业等级不合并成一个数字。
- V467 的生活职业 5 级、修炼职业 12 阶、女性专属资格/职业定义、私人服务对象和模板身份均有版本化数据；V495 的关系阈值只是后续主动离职审查输入，不直接终止合同；V532 负责世界唯一职业身份及跨 TurnTransaction/Undo/SaveBundle 的闭合。
- RES-01—07 已闭合可携带实物 Book/Tool 的库存/持有/绑定/解绑、课程准入与 NPC 求职/雇佣证据交接；RES-08-A 对没有真实 Facility 实例的岗位 fail-closed。Blueprint 不是物理空间。
- NPC 自主取用工具/选课/排程/学习、私服关系触发离职审查、Facility 实体化与空间访问分别归入 V20.72 Employment Runtime / V20.74 Spatial Graph 后续阶段；资格撤销/续期生命周期列为未来扩展，不因 PRE09 清单之外的自然扩展而无限扩大当前 PRE。
- **Status: PRE09_CORE_IMPLEMENTED / LATEST_FULL_PRE_CI_PENDING / FUTURE_RUNTIME_BOUNDARY_EXPLICIT。**

## 79. PRE-12/V545 — Self-contained regression build correction (2026-12-31)

- V545 test imports the compiled `.test-build/domain/npcAgentRules.js` and `npcMemoryEvidenceRules.js`. The original script omitted the build; commit `208e104` added a compile step, but Full PRE Run #1500 (`52848076168`, HEAD `208e104`) reached 190/193 steps and then failed at the final regression gate because the isolated TypeScript entrypoint omitted ambient `Character` augmentations from `domain/v213ModelExtensions.ts` (notably `lifeStatus`). Imported NPC practice/insight/book-study rules therefore failed static compilation.
- Commit `a3859f312fc78c57d0dccaf22f98a859971f1a7c24dfc377c24e97e2652d7724` expanded the V545 build inputs to match the authoritative type augmentation/dependency set already used by V336/V338/V340: `types.ts`, V213/V214/V216/V217 extensions, world policy, numeric/learning/technique/ability/character-profile rules, NPC practice/insight/book-study/agent and memory-evidence rules. It uses `--noEmitOnError`.
- Full PRE Run #1519 (`52857146542`, HEAD `a3859f3`) stopped earlier at the repository-wide TypeScript check due to V550's separately discovered `preparedRaw`/raw lookup type inference errors; it did not reach V545. Commit `eedef9a6f095046c749f9655e8084777bf8a7da408e7d6fe481b8c98c518d3e4` fixes those V550 static types.
- Full PRE Run #1520 (`52857442253`, HEAD `eedef9a6`) is now running with both fixes and the V550/V551 gates. Browser Run #87 (`52858634690`, HEAD `392ffd97`) completed successfully: V545 build preflight, V550/V551 unit tests, B01, V550 opening bootstrap, B02 ten-year SaveBundle/tamper rejection and V549 pre-import backup restore all passed. Full PRE Run #1520 (`52857442253`) passed full TypeScript and is currently running the PRE-11/V529-01 3,600-day cruise (step 141), with no failed steps. Browser Run #81 previously passed B01/V550/B02/V549 but did not execute V545.
- **Status: V545_RUNNER_FIX_COMMITTED / PRE-FLIGHT_VERIFIED / FULL_PRE_CI_PENDING.** Do not mark CI_ACCEPTED until Full PRE Run #1520 passes the final V545 regression and every later gate.


## 80. PRE-12/V548 — Ten-year archive manifest/chunk and browser SaveBundle acceptance (2026-12-31)

- V548 extends the existing B02 real Chromium workflow; no new archive model, importer/exporter, IndexedDB adapter, or browser harness is created.
- The production `storyArchiveRepository.appendStoryArchiveSegments` path writes 3,600 daily scenes across ten 360-day game-calendar years. Production `exportFullSave` must embed cursor 3,600 in 225 flattened 16-scene chunks.
- The browser attempts a tampered final-chunk import and requires fail-closed rejection with unchanged GameStore time and active archive cursor. It then imports the valid bundle, reloads the real app, and verifies the final scene ID/body through the production repository and archive Store.
- Test/report: `tests/browser/prestage-save-bundle-roundtrip.mjs`, `docs/engineering/PRE_V20_72_PRE12_LONGSPAN_ARCHIVE_SCALE_V548.md`; B02 report extended in place. Trigger commit `a5ce321`; Browser Run `52849643224` (trigger SHA `4f7ef170...`) is in progress. The immediate run on `a5ce321` was cancelled by the documentation-only B02 report commit; the replacement run includes the same code/test SHA ancestry.
- This proves archive/SaveBundle scale and restoration, not ten-year world simulation (PRE-11/V529 owns that). No gameplay semantics changed.
- **Status: CLOSED / REAL_BROWSER_RUNTIME_VERIFIED.** Run `52849643224` passed the final B02 ten-year export/import and reload assertions; log confirms 3,600 scenes, 225 chunks, tampered import rejected, and final scene/cursor restored.


## 81. PRE-12/V549 — Pre-import backup restoration (2026-12-31)

- V549 extends the existing B02/V548 real Chromium SaveBundle test; it does not create a second backup or browser implementation.
- The test creates a durable +48-hour GameStore mutation while retaining the 3,600-scene archive, imports the original valid SaveBundle through production `importFullSave`, then invokes production `restoreLatestPreImportBackup`.
- After a second full reload, it requires the exact pre-import world time, cursor 3,600 and final scene ID/body to be restored from the checksum/manifest-validated backup.
- Test/report: `tests/browser/prestage-save-bundle-roundtrip.mjs`, `docs/engineering/PRE_V20_72_PRE12_PREIMPORT_BACKUP_RESTORE_V549.md`; B02 report extended in place. Trigger source/test commit `6515c7b5c46203bcfe214fcd730d483b0375fdc097d0fc455bd3b88708d10fab`; Browser Run #73 (`52850282025`, HEAD `9e26bd21`) passed and verified pre-import time 48/cursor 3,600/final scene after restore.
- **Status: CLOSED / REAL_BROWSER_RUNTIME_VERIFIED.** Run `52850282025` passed; logs confirm pre-import GameStore time 48/cursor 3,600/final scene restored after import/reload. PRE-12 remains OPEN only for the remaining legacy migration/recovery matrix and Full PRE CI.


## 82. PRE-03/V550 — Initial protagonist technique library bootstrap (2026-12-31)

- Audit confirmed the opening AI response can contain protagonist `skills`, but before V550 those initial technique rows were normalized into the character without creating matching world `TechniqueDefinitionRecord` entries. This left the protagonist's first technique path outside the canonical library even though NPC/template/book/insight/faction paths were already gated by V389–V410/V507/V510.
- V550 adds `buildInitialProtagonistTechniqueBootstrap`: it validates the opening skill rows, maps only registered technique templates into immutable `source: world` definitions, sets runtime tier/proficiency/mastery/use-credit to the deterministic starting state, binds definitionId/version and canonicalizes the effect profile from the template. Potential tier and eligibility metadata remain explicit; non-technique skills are preserved.
- The bootstrap rejects AI-supplied library references, unsupported/malformed skill rows, unregistered active-combat channels, protagonist dual/female-NPC-only skills and male-protagonist female-only skills. OpenAI-compatible and Gemini prompts now state the candidate-only contract; numeric effects and runtime progression are never trusted from the model.
- `startGame` builds the bootstrap before world mutation, then imports its definitions after `useWorldStore.reset()` and before protagonist/template character writes inside the existing `world.initialize` authoritative transaction. Definition IDs are recorded in the command parameters/result for traceability. No second library or acquisition engine is created.
- Source/test: `domain/initialTechniqueBootstrapRules.ts`, `domain/techniqueInsightDefinitionRules.ts`, `services/actionHandler.ts`, both AI provider prompts, `tests/v550-initial-protagonist-technique-bootstrap.test.mjs`; real browser test `tests/browser/prestage-initial-technique-bootstrap.mjs` calls production `startGame` against an intercepted opening AI transport and reads back the canonical WorldStore library/protagonist link. Full PRE and Browser workflows/artifacts updated. Chromium Browser Run #80 (`52853999194`, HEAD `8de4f6b8`) passed: one AI fixture, one canonical WorldStore definition, protagonist definition reference, runtime tier 1/potential tier 4/proficiency 0. Current code/test checkpoint: `8de4f6b84a30854122ff1002f8559535af4767739c03b9ef1c4c50751287aad9`; Full PRE workflow includes a dedicated V550 step before the long-span cruise.
- **Status: IMPLEMENTED / BROWSER_RUNTIME_VERIFIED / FULL_PRE_CI_PENDING.** Browser Run `52853999194` passed the real `startGame`→WorldStore library→protagonist reference readback. The dedicated V550 Full PRE test remains pending in Run #1516.


## 83. PRE-01/02/V551 — Technique progression numeric calibration acceptance (2026-12-31)

- V551 distinguishes numeric calibration from the already-closed deterministic effect-template matrix (V406) and progression correctness/overflow tests (V387/V335). It accepts the current versioned V2 coefficients for the V20.72.0 pre-stage without changing gameplay formulas: 100 points/runtime rank, 1 point/actual training hour, +10% per enlightenment rank above 1, +20% per character-capability rank gap, +1 per newly credited successful active use, maximum 24 training hours/action.
- Production-calculator simulations: full potential-12 mastery at capability 12 requires 648/432/309 hours for enlightenment 1/6/12 with one-hour actions (NPC one-hour/day schedule), or 648/432/312 hours with 24-hour player actions. At equal rank one runtime rank is 100h at enlightenment 1 and ~47.62h at enlightenment 12; maximum gap 11/enlightenment 12 is ~14.88h per rank. A 24h action at maximum modifiers yields 161.28 points, not instant potential completion.
- Comparison uses the existing numeric pack without retuning: tier1→2 requires16 cultivation EP; passive growth .01 EP/h × aptitude1–5 multiplier1–3 means1,600h to533.33h. The technique window is faster than cultivation breakthrough but still consumes real in-world time; potential/capability ceilings remain separate. Active-use watermark prevents duplicate credit.
- Test/report: `tests/v551-technique-progression-calibration.test.mjs`, `docs/engineering/PRE_V20_72_PRE01_PRE02_TECHNIQUE_PROGRESSION_CALIBRATION_V551.md`; runner `test:v551-technique-progression-calibration` is a dedicated Full PRE step after V550 and before the PRE-11 cruise.
- **Status: CALIBRATION_ACCEPTED / FULL_PRE_CI_PENDING.** Browser Run #87 (`52858634690`, HEAD `392ffd97`) passed the V550 and V551 pure contract preflight steps (6/7). Full PRE Run #1520 (`52857442253`, HEAD `eedef9a6`) has passed full TypeScript and is running with V551 queued later in the matrix; close after the authoritative Full PRE step and all later gates pass. This acceptance applies to the V20.72.0 pre-stage and does not pre-approve future V20.74–V20.80 balance retuning.
