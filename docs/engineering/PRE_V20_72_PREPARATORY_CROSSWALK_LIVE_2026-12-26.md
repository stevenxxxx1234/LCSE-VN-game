# V20.72.0 前预备工程：实时源码交叉核对（2026-12-26）

> 本文是本轮恢复后基于实时分支源码、测试和 CI 得出的唯一实时 PRE-01—PRE-12 交叉核对入口。它不是阶段验收，也不把历史设计稿或旧检查点当作当前实现事实。后续实质工程单元完成后，应在同一文档中更新对应状态与证据；不要另建同目标索引。

## 1. 本次审计基线

- 仓库：`stevenxxxx1234/LCSE-VN-game`
- 开发分支：`feature/pre-01-02-technique-progression`
- 本文档同步前的源码 HEAD：`f2e0b27c926c595a28559166e0b393acb90c6dcea966ab6d8c3a1d6fb8627911`（V500 代码/测试修复提交）
- 本文档同步前仓库 API 最后推送时间：`2026-12-26T14:59:33Z`
- 最近已完成全量验证：Run #929 / `51963655777`，HEAD `f272af713d1bf1b87df85fe099e880f8a39e858e8cfec60de7b070b5b698e673`，`success`；130/130 steps 完成，覆盖 V499、全仓 TypeScript、生产构建与既有保护回归。
- V500 新代码验证：Run #932 / `51964782753`，HEAD `f2e0b27c...`，截至本次文档写入时仍在运行；不得将其标记为通过。
- #929 验证链接：https://github.com/stevenxxxx1234/LCSE-VN-game/actions/runs/51963655777
- #932 验证链接：https://github.com/stevenxxxx1234/LCSE-VN-game/actions/runs/51964782753

本轮 CI 修复提交只修复两个测试契约错误：
1. PRE-09/V492-R3：测试改为匹配当前 `latestProfileEligibility` 与被固定的 Job Profile / Profession Definition 版本字段。
2. PRE-09/V494-R3：自定义职业定义夹具使用 `sourceKind: 'player-authored'` 的规范来源指纹，不放宽职业定义库的 provenance 校验。

两项均未放宽或替换生产运行时门禁。Run #919 全部通过，覆盖 V492—V495、RES-01—05 及工作流末尾的既有双模式、关系、功法、NPC、存档回归步骤。

## 2. 状态定义

- **实现并有针对性测试**：当前源码和针对性测试可相互对应；不自动等于运行时或阶段验收。
- **部分实现**：已有真实代码，但规划要求的完整执行闭环、跨域连接、持久化、恢复或回归证据仍有缺口。
- **未验证/未闭合**：本次没有足够源码和测试证据证明规划要求已经完整实现。
- **阶段未验收**：除逐单元测试外，仍需跨系统验收、回放、存档兼容、构建、基线和发布验收材料。

## 3. PRE-01—PRE-12 实时交叉核对

| 单元 | 当前状态 | 已核实的主要源码/测试 | 尚未闭合的规划要求 |
|---|---|---|---|
| PRE-01 功法模板、分类、数值与效果类型 | 部分实现 | `domain/techniqueTemplateRules.ts`、`domain/techniqueRules.ts`、`domain/abilityCatalog.ts`；V387、V400、V401、V410 测试 | 模板覆盖与编辑/批量生成/全部世界入口的一致性仍需逐项核实；不得把旧目录标签或历史存档迁移误当作允许新增内容。 |
| PRE-02 潜力等阶、运行等阶、熟练度与掌握境界 | 已实现核心 V2 规则，阶段未验收 | `domain/techniqueProgressionRules.ts`、`domain/abilityRules.ts`；V387、V335—V337、NPC 修炼与学习回归 | V2 规则已有版本化基数、悟性加成、修为/精神上限、等级差加成和主动成功使用计入机制；系数的长期数值平衡、旧档迁移、所有获取/训练/战斗使用写回路径仍需作为整体验收，不应再重复造第二套进度计算器。 |
| PRE-03 统一功法库、书籍/模板/编辑和世界内容生成 | 部分实现 | 现有能力目录、模板注册、书籍学习、NPC 悟道/研修、势力课程学习路径 | 尚无证据证明玩家编辑、AI 批量提案、初始世界生成、商店/势力/遗迹/NPC 自主获取等所有入口共用完整的一套目录校验与发布管线；需要按入口核对，禁止另建平行技能库。 |
| PRE-04 双修场景专用效果 | R1/V496 计算契约、R2/V497 权威后提交结算、R3/V498 专用选择 UI、V499 普通被动修为差额修正确已实现；真实浏览器/事务故障恢复仍未闭合 | `domain/dualCultivationSceneRules.ts`、`StorySegment.dualCultivationScene`、`settleCommittedDualCultivationScene`、`DualCultivationSceneDialog.tsx`；V496/V497/V498/V499 | CI #929（130/130）已在 V499 HEAD 全量通过，覆盖 V496—V499、全仓 TypeScript、生产构建及既有回归。V499 结算为“场景目标总增量 − 同 Tick 已入账普通被动增量”，标准 world Tick 不变，V1 十二阶速率固定。仍需对真实内部检查点中途失败、回滚、重试幂等、浏览器场景执行和旧存档读取做运行时集成验证，暂不标记 PRE-04 closed。主角唯一男性 CharacterId，参与者为女性 NPC，功法必须女性专属并带双修标识；女方双修功法的场景效果只针对主角；非双修情爱快捷项和故事模式保持原行为。 |
| PRE-05 女性专属物品/能力限制 | 部分实现 | `domain/femaleOnlyRules.ts`、`domain/equipmentRules.ts`、`domain/abilityRules.ts`、`services/abilityService.ts`；V411 与 V335 回归 | 已有物品使用校验和能力学习/使用限制，但尚未形成对创建、获取、学习、装备、消耗、转交、存档迁移、UI及所有权威服务入口的完整入口矩阵证明。不得将性别限制扩展到用户未设定的其他玩法。 |
| PRE-06 势力准入与职业准入分离 | 实现并有针对性测试 | `tests/v412-faction-profession-admission.test.mjs`、现有 Faction Admission / Profession 校验 | 维持“技能/修为门槛”与“职业身份/职业门槛”独立；仍需纳入跨系统入职和旧存档验收，不建立第三套准入权威。 |
| PRE-07 领地身份、组织成员、雇佣、贡献与人口/队伍 Cohort | 大部分实现，跨系统验收未闭合 | `domain/factionMembershipRules.ts`、`factionMembershipApplicationRules.ts`、`factionMembershipContributionRules.ts`、`territoryPopulationRules.ts`、`factionCohortRules.ts`、`services/factionCohortMaterializationService.ts`；V413—V445 | A 领地身份、B 组织成员、C 雇佣必须继续独立；V421 读模型测试已合并进 V414，不是缺失单元，禁止重复建 V421 测试/服务。仍需核实 Cohort 转个体后的数量扣减、人物创建和回读跨域闭环，以及军队 Cohort 后续真实执行边界。 |
| PRE-08 多层组织、总部/分支/子公司、控制权和股权 | 部分实现 | `domain/factionOrganizationStructureRules.ts`、`components/FactionOrganizationEditor.tsx`；V430、V431 | 已有多层 parent 图、显式控制图、独立股权台账及环检测；V430 文档明确指出 Faction 删除/移动/合并及导入/恢复的 dangling-reference 级联保护尚未覆盖。不得用股权比例自动推导控制权。 |
| PRE-09 职业定义、Job Profile、资格、课程/书籍/工具/设施资源 | 部分实现，最近闭合点 V495 + RES-05 | `professionDefinitionLibrary`、`professionJobProfileLibrary`、`professionQualificationLibrary`、Course/Book/Tool/Facility Catalog、`professionJobProfileReferenceBindings.ts`、`professionQualificationCharacterLedger.ts`、`professionJobProfileCandidateEligibility.ts`；V467—V495、RES-01—05 | V492—V495 已有候选资格共用门禁、角色持有的资格凭证账本、职业/岗位版本固定和私人服务单一目标。课程/书籍/工具/设施目前以资源元数据和引用核对为主；缺少的实际学习/课程完成/资格签发/工具持有/设施访问证据必须保持 UNKNOWN，不能伪造为合格。需要在后续教育运行时接入前闭合实际资格来源。 |
| PRE-10 多面试官、1—7 轮、策略评估、薪酬接受与雇佣 | 核心流程已实现并有多项集成测试；阶段未验收 | `services/factionAdmissionInterviewService.ts`、Player Job Interview Rules/Panel、V446—V466；V463 验证仍使用当前 mode-aware GameAction/TurnTransaction | 已实现 1—3 位面试官、最多 7 轮、分支策略与独立锁定、最终薪酬报价接受回执及 C 层正式雇佣绑定。仍需端到端核实人物/关系回读、资金/岗位配额/合同和中断恢复；不得由叙事文本直接转账、转物品、入职或改关系。破格应聘仅主角可用。 |
| PRE-11 多年巡航与 NPC/世界同步 | V500-R1 已实现用户选择跨度和 24 小时切片式标准 Tick 编排；最长 20 游戏年；跨年行为/真实长跨度故障恢复仍待集成验收 | `domain/storyCruiseRules.ts`、`components/GameScreen.tsx`、`domain/gameActionContract.ts`、`services/actionHandler.ts`、`domain/worldScheduler.ts`、`domain/worldTickRuntime.ts`；V207、V372、V378、V500 | 原 4 小时硬编码已移除，改读既有时间控件（沿用 360 天/游戏年）；巡航范围 1 小时—20 游戏年。单次标准 world.advance 上限仍为 10 年且未放宽；长巡航按最多 24 小时分段，逐片复用原权威 Tick 与各自稳定 requestId+sliceIndex 幂等键，全部处于同一外层巡航 TurnTransaction；世界叙事事件只在最终切片触发一次；普通推进未传选项时保留原事件触发条件。LOD 1/6/24/168 小时、每 Tick 32 项预算、工资/收益/工作/社交/悟道/研修既有语义均不改。限制：AI 巡航多幕正文仍在时间切片前一次性生成和归档，尚未证明叙事幕与各年世界状态逐段交替同步；需要长跨度真实集成运行（至少 1 年/10 年）、工资/工作/社交/关系/年度汇总/世界事件守恒、归档时间线、事务中途失败回滚/恢复/重复提交和存档读回验证。V500 CI #932 待结论，不能标记 PRE-11 closed。 |
| PRE-12 追加式完整场景历史仓库 | 核心实现和集成测试较完整，发布验收未闭合 | `domain/storyArchiveRules.ts`、`services/storyArchiveRepository.ts`、`stores/useStoryArchiveStore.ts`、SaveBundle；V370、V372、V374、V375、V378—V382 | 已覆盖生成分段追加、generation+cursor 回滚、CAS 原子激活、不可变世界槽位引用、独立嵌入导出/分阶段导入、损坏归档 fail-closed 和旧 IDB 迁移兼容。仍需与多年巡航恢复、NPC 有界记忆/按证据引用读取、整套存档替换及浏览器运行验收联合测试。 |

## 4. 当前可认定的检查点

1. PRE-09/V492-R3、V494-R3 的测试修复均已提交；对应 CI #919 全部 126 项通过。
2. V492 使用同一资格评估函数供 NPC 岗位发现、申请前置校验与 C 层正式雇佣复核；资格缺证据时保持 `UNKNOWN`。
3. V493 的凭证台账是 Character 所有的附加式授权记录，不等于资格签发/考核服务。
4. V494 将有效且与职业定义绑定的资格凭证接入岗位候选门禁；V495 将岗位/职业版本固定到雇佣合同并约束私人服务目标。
5. RES-01—05 是 Book/Tool/Course/Facility/Qualification/Job Profile 元数据与引用的边界，不代表已经实现真实课程授课、书籍物品库存、工具消费或设施建造。
6. PRE-11 的 story-cruise 不是“完全不存在”；具体缺口是多年度世界模拟目前仍然以单次长 Tick 运行，不能声称已达成持续模拟等价。

## 5. 阶段收尾的剩余工作队列（不重复已关闭单元）

1. **PRE-04/RUNTIME**：在已有双修场景结算点内找到并复用唯一权威事务路径，将已有场景专用系数接入；补齐女性 NPC/主角身份、场景参与者、重复执行、失败回滚和状态回读测试。
2. **PRE-11/CRUISE**：基于现有 `story-cruise` 和 `world.advance` 做分段编排；先写清 NPC 日程、工作班次、社交、求职、修炼、工资/收益、关系漂移、世界事件各自的模拟频率与累计不变量，再实现可中断/恢复、幂等执行和分段结果回读；不得改写标准单次 Tick 的现有语义。
3. **PRE-09/EVIDENCE**：明确教育运行时真正产生哪些课程/考核/资格证据；在其权威服务尚不存在时，候选资格仍应返回 UNKNOWN，禁止给出虚假通过。
4. **PRE-05/ENTRY-MATRIX**：对女性专属能力与物品的所有权威读写入口逐项审计并补测试；保持历史无标记数据的既有兼容行为。
5. **PRE-08/REFERENCES**：补 Faction 生命周期/导入恢复对 parent、controller、equity 引用的级联校验或 fail-closed。
6. **PRE-01/03/02**：逐一核对模板类别×效果模式×效果作用域覆盖、所有学习来源与模板目录一致性、旧档迁移、数值系数平衡；共用现有规则，不复制进度或内容库。

## 6. 阶段版本交付门槛

本预备阶段现在**不得标记完成**。在交付前必须同时完成：
- PRE-01—PRE-12 每个单元逐项对应到唯一实现、唯一权威写入服务、针对性测试和明确的关闭状态；
- 人物、能力、职业、组织、招聘、世界时间、关系、归档/存档的真实跨域验收与回读；
- 双模式、女性专属、双修场景规则、全局内容禁令和旧存档兼容回归；
- 至少对关键跨域流程完成中断、重试、幂等和回放验证；
- VERSION、CHANGELOG、ROADMAP CROSSWALK、FEATURE INVENTORY、DOMAIN AUTHORITY MATRIX、DATA MIGRATION、TEST、REPLAY、SAVE COMPATIBILITY、REGRESSION、BUILD、BASELINE HASH、RELEASE ACCEPTANCE 等版本交付材料。

## 7. 不作为实时事实的旧资料

以下项目状态资料仅作历史记录，不能覆盖本文件对当前分支源码和 CI 的核实结果：`docs/engineering/CURRENT_PRESTAGE_CHECKPOINT_2026-12-25.md`、`docs/CURRENT_ENGINEERING_STATUS.md`、`docs/engineering/PRE_V20_72_PREPARATORY_AUDIT.md` 和旧的 `PRE_V20_72_RESOURCE_LIBRARY_UNIT_INDEX_V484_*` 文件。后续只允许一个实时 PRE 阶段交叉核对入口；历史报告不再平行生成相同目标的“当前状态”。
