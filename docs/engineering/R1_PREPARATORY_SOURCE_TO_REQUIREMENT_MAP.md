# R1 预备工程源码映射与根因审计

版本性质：只读 R1 基线源码映射。此文档说明现有实现及阶段缺口，不表示 PRE-01 至 PRE-12 已完成。
代码起点：R1 / V20.73.72.4，SHA-256 `ca012c5fc0012f5bcd605c119699377d1f90e8642aa2f7ff5ac2fc7e6130ee31`。
实际路线阶段：V20.72.0 阶段前的预备工程。

## 1. 使用边界

- 本审计只读 `/mnt/data/work/r1-clean`，即从原始 R1 ZIP 解出的干净源码。
- `/mnt/data/work/r1` 是包含 58 个源码/测试差异的候选副本；候选差异不代表基线实现，也不应倒灌到本基线分析。
- 每项“已有”只说明能找到代码，不等于完成阶段验收。实现、测试、事务/Readback、存档兼容和浏览器/Windows 运行证据分别判定。
- `services/actionHandler.ts` 是中心编排入口，任何针对它的修改必须先证明具体流程必要性，并冻结双模式、巡航、关系、NPC Tick、归档等相关路径。

## 2. PRE-01 功法分类、效果模板和数值目录

### R1 入口和现状
- `domain/abilityCatalog.ts`：定义 `ABILITY_CATEGORY_CATALOG`，当前包含 life_profession、combat、cultivation_profession、technique、spirit_technique、secret_art 六类；书籍解析及 `toAbilityRecord()` 负责从书籍定义转换已学能力。
- `domain/techniqueRules.ts`：`createTechniqueEffectProfile()`、`validateTechniqueEffectProfile()`、`techniqueRuntimeSlotForAbility()`、`resolveTechniqueRuntimeBonuses()` 提供功法效果类型、数值 profile 和战斗/被动运行投影。
- `domain/numericRulePack.ts`：保存数值上限、基础规则与战斗/成长数值常量。
- `domain/abilityRules.ts`：资格、训练和主动使用校验。
- `services/abilityService.ts`：玩家学习/训练以及 NPC 悟道、读书、练习的写入服务。
- `components/FactionOrganizationEditor.tsx`：势力课程/功法 Offer 编辑；`components/CharacterScreen.tsx` 显示角色已学能力。

### 明确缺口
- 现目录有类别基础，但 PRE-01 要求的所有分支/效果模式/状态作用域并未形成统一、可被所有创建入口复用的 canonical template schema。
- 当前主修心法/精神修炼、身法/防御、杀法、辅助与秘术的效果允许字段和数值约束分散在 techniqueRules、abilityCatalog、学院/书籍/UI 之间；还不能据此称完整模板体系已完成。
- 五品质、十二潜力等阶与不同功能类别的稀有度区间要统一版本化；不能让 AI 直接生成数值效果或任意 profile 字段。
- PRE-01 要求的完整描述需同时服务相关游戏场景，但场景文本不应成为权威数值来源。
- `life_profession` 当前最高 9 阶；生活职业五阶设定在 PRE-09，不能在 PRE-01 一并随手降阶。

状态：PARTIAL_IMPLEMENTATION / NOT_ACCEPTED。

## 3. PRE-02 潜力等阶、运行等阶、熟练境界

### R1 实际调用链
- `domain/abilityCatalog.ts#toAbilityRecord` 把书籍的 `bookTier` 赋到 `AbilityRecord.tier`。
- `domain/abilityRules.ts#validateAbilityLearning` 当前同时检查悟性不低于 `ability.tier`，并在类别要求修为时把 `ability.tier` 用作隐含最低修为门槛；另有显式 `minimumCultivationTier`、资质、元素、职业和前置能力验证。
- `domain/abilityRules.ts#addTrainingProficiency` 当前按单一 `tier` 和 proficiency 训练；当类别要求修为时，若 `cultivationTier < ability.tier`，直接拒绝训练。其进度目前是每训练小时加一熟练点，100 点升一级，没有阶段文档规定的悟性差值/主动使用/超然境完整流程。
- `services/abilityService.ts` 的玩家训练入口调用上述规则；NPC 训练由 `domain/npcPracticeRules.ts` 规划合同并由 `executeNpcPracticeDuringWorldTick()` 写入。
- `domain/npcInsightRules.ts#resolveNpcInsightCandidate` 取 `currentTier = min(cultivationTier, enlightenmentTier)` 作为候选等级；精神功法候选还需要重新梳理精神等阶语义。
- `domain/npcBookStudyRules.ts` 管理 NPC 读书目标/合同；`services/abilityService.ts` 中 NPC book study executor 最终完成学习写入。
- `domain/factionAcademyRules.ts` 多处直接以 `ability.tier` 比对课程最低等级和人物修为；`services/factionAcademyService.ts#studyFactionOffer` 执行课程学习。
- `domain/techniqueRules.ts#resolveTechniqueRuntimeBonuses` 将当前 `ability.tier` 用于生成 profile，并累计人物装备/选取功法的状态数值。
- `domain/combatAbilityExecutor.ts#abilityScaledAttacker` 使用 `ability.tier` 计算主动攻击倍率；`domain/combatSnapshot.ts` 与 `services/combatService.ts` 构造/消费战斗快照。
- `components/CharacterScreen.tsx` 当前只显示 `${ability.tier}阶`，没有分离显示潜力/当前运行/熟练境界。

### 关键根因与必须分开的规则
- 一个字段 `AbilityRecord.tier` 同时承担书籍潜力、学习门槛、已掌握等级、效果等级和 UI 展示，语义耦合是确实存在的问题。
- 文档明确：七阶功法可由三阶人物学习、持有、装备和选取；从一阶运行，当前最高运行到三阶；人物突破四阶后可继续提升。角色修为是运行上限，不是高潜力书籍的学习/装备门槛。
- 精神功法运行上限必须同时受角色修为和精神等阶约束；不是只用精神等级替代修为上限。
- `minimumCultivationTier` 等显式门槛必须独立保留。悟性门槛和书籍阅读时间目前也存在显式检查；阶段文档同时把悟性列为训练进度因素。是否保留所有旧悟性前置检查必须逐条比对既有设定，不能把它们误当成修为潜力门槛，也不能顺手删除。
- `增强资质`、`爆发绝招` 当前在 `abilityRules.ts`/`techniqueRules.ts` 有七阶及紫色以上的明确特殊门槛；字段分离后应按规则语义判断此处检查的是潜力/定义阶还是实际掌握阶，不可用改字段名替代分析。
- 旧存档缺少新潜力字段时存在历史歧义；迁移必须保留旧 tier，不重置角色等级/熟练度、不自动升阶；运行投影按当前人物上限裁剪，不能销毁底层历史值。

状态：R1 中央模型缺口明确；候选代码存在，但未接受。NOT_ACCEPTED。

## 4. PRE-03 统一功法库和编辑

### R1 实际结构
- `abilityCatalog.ts` 是书籍解析/能力归一工具，并非全游戏可编辑的 canonical Technique Definition Registry。
- 势力的 `techniqueOffers`、`learningOffers` 和 `libraryOffers` 存于各个 Faction；`domain/factionLibraryRules.ts` 生成默认典籍 Offer，`services/factionLibraryService.ts#purchaseFactionLibraryBook` 负责典籍购买事务。
- `components/FactionOrganizationEditor.tsx` 在势力内部编辑 Offer；`components/FactionScreen.tsx` 展示、购买课程与图书馆书籍。
- NPC 悟道生成的已学能力写入 Character Skills；商店/势力典籍从 Offer 产生单独书籍物品。

### 缺口
- 当前不存在一个完整 canonical definition registry，让全局模板、已学能力、书籍、势力 Offer、商店和 NPC 生成都引用可版本化的同一功法定义。
- 尚未看到完整支持新增/编辑/批量完善/范例收藏/停用且保护历史引用的一体化编辑管理器。
- 不能把每个 Faction 的 Offer 数组简单搬进全局库；需要保留 Offer、库存、书籍物品、购买和历史来源的身份差异。

状态：PARTIAL_IMPLEMENTATION / NOT_ACCEPTED。

## 5. PRE-04 原有双修机制（强保护项）

### 当前流程入口
- `domain/gameActionContract.ts` 把玩家动作声明为 `story` 或 `erotic` 模式。
- `components/GameScreen.tsx` 有独立 `runEroticAction()`，以交互目标列表、视频触发和 `handleInteractionAction()` 进入情爱交互；普通故事走 `handleStoryAction()`/`dispatchGameAction(mode:'story')`。
- `services/actionHandler.ts#dispatchGameAction` 按模式进入既有 story/interaction 流程；这是禁止随意重构的中心路径。
- `domain/npcInsightRules.ts` 仅对女性候选开放辅助/秘术双修分支；`domain/abilityRules.ts#validateAbilityLearning` 限制双修功法学习者为女性 NPC；`domain/techniqueRules.ts#validateTechniqueEffectProfile` 要求双修 profile 为 `female-npc-only`。
- 当前 `resolveTechniqueRuntimeBonuses()` 的 `ADDITIVE_EFFECT_KEYS` 仍含 `dualCultivationGrowthBonusBps`，并在普通角色装备/选取的通用投影循环中处理；这需要判断场景作用域是否存在泄漏，但必须先确认实际 dual settlement caller 与心法双用途语义。

### 缺口和保护要求
- 双修 UI/快捷入口和故事/情爱分流必须保持原样，不可为了接入 LCSE 改写。
- 阶段文档要求明确参与者、各女性 NPC 本轮技能与时间，并分别计算主角和每个女性 NPC 的修为增益；当前尚未证实所有这些数据从 UI 选择贯穿到权威结算/Readback 的完整闭环。
- 在找到实际场景调用和事务路径之前，不要删除或移动 `dualCultivationGrowthBonusBps`，也不要声称只隔离普通被动加成就完成双修机制。

状态：EXISTING FLOW PROTECTED / FULL SETTLEMENT NOT_ACCEPTED。

## 6. PRE-05 女性专属物品/装备/功法边界

### R1 现状
- `domain/equipmentRules.ts#canCharacterUseEroticAttireSlots` 及 `validateEquipRequest()` 只对内衣/丝袜槽应用女性 NPC、非主角和魅力门槛。
- `domain/itemTransaction.ts#planEquipItem()` 在规范物品事务层重复执行相同的特殊槽规则。
- `domain/techniqueRules.ts` 的 effect profile 有 `genderRestriction`；双修必须女性 NPC 专属。
- `domain/abilityRules.ts#validateAbilityLearning` 只为双修学习者做性别判断；没有发现对所有 female-only 非双修功法统一通用的学习/使用边界。
- 普通物品、获取、交易、饮用/消耗与效果应用是否有统一 generic female-only 模型，当前未证实。

### 缺口
- 性别专属属性、双修身份和物品所有权/使用权需要分开；不能仅做 UI 隐藏按钮。
- 补充规则时必须保持既有内衣/丝袜槽位的女性 NPC/魅力/主角限制，不可覆盖或弱化。
- 旧存档字段缺失应保持旧语义，不默认普通物品为女性专属。

状态：PARTIAL_IMPLEMENTATION / NOT_ACCEPTED。

## 7. PRE-06 势力准入职业选项

- `domain/factionAcademyRules.ts` 包含 `FactionAdmissionPolicy`、职业/技能门槛验证、女性魅力门槛及组织等级推导。
- `components/FactionOrganizationEditor.tsx` 的准入/课程/招聘岗位选项多来自 `ABILITY_CATEGORY_CATALOG`。
- 当前 UI 里的生活职业/修行职业选项实质上混用 Ability Category/SubCategory，而不是独立的 Profession Definition Catalog。
- `validateFactionAdmission()` 能检查类别、子类、技能类型/等级、修为等条件，但必须对照 UI 的可选项、默认值和实际校验字段验证一致性。

状态：FOUNDATION_PRESENT / CATALOG-UI-RULE CONSISTENCY NOT_ACCEPTED。

## 8. PRE-07 居民/公民、组织成员、雇员分离

- `domain/v213ModelExtensions.ts` 添加 `memberCharacterIds`、applications、enrollments、jobApplications 等扩展。
- `domain/factionIdentityRules.ts` 有 `FactionRoleAssignment`（member/leader/owner/controller/manager/supervisor/executive/custom）与稳定 CharacterId；`deriveFactionRoster()` 会聚合成员 ID、角色指派和 Professional 雇佣合同形成组织名册。
- `services/factionIdentityService.ts` 负责角色/势力身份关系写入和同步。
- `types.Profession` 合同含 `employerFactionId`、岗位、关联技能和合同状态；员工身份能从有效雇佣合同推导，不要求将其视为普通组织成员。

缺口：没有充分证据显示居民/公民/国籍/地域归属已有独立的权威关系类型；旧 members 数组不能推断为公民或雇佣关系；就业、组织会员、领地居民和统治势力成员的迁移策略未完成。

状态：MEMBERSHIP/EMPLOYMENT PARTIAL / CITIZENSHIP NOT_EVIDENCED。

## 9. PRE-08 总部/分支/子公司/控制与股权

- `Faction` 有 `headquartersFactionId`、`administrativeLevel`、`ownerCharacterId`、`controllerCharacterId` 和 roleAssignments 等结构。
- `domain/factionAcademyRules.ts#validateFactionHierarchy` 当前明确只允许 association 总部/分部两级；分部不能再成为另一个分部的总部。
- `domain/factionIdentityRules.ts` 区分角色层面的 owner/controller/manager/leader 等职务。
- 尚未看到统一建模多层子公司、跨地理区域部署、多方股权和收益权益、实际控制、法律所有权、指挥管理、行政归属的完整关系图。

状态：PARTIAL IMPLEMENTATION；两级协会模型不能直接扩展成完整公司/政治多层级结构。NOT_ACCEPTED。

## 10. PRE-09 职业定义库/技能树/职业成长

- `types.Profession` 当前主要是角色持有的雇佣/职业合同；`domain/professionRules.ts` 把现代合同绑定到精确的已学 Skill ID，并核验类别、子类、技能等级和修为支撑。
- `services/professionalService.ts` 创建/终止职业合同并提供专业服务；这是可复用的真实业务基础。
- R1 没有被证实存在全局 Profession Definition/Career Catalog、职业技能树、转职路线、材料/教材/设施/资格/课程完整关系。
- `ABILITY_CATEGORY_CATALOG.life_profession.maxTier` 当前为 9，和 PRE-09 生活职业五阶目标不同；修行职业仍走十二阶。
- `abilityCatalog.ts` 的生活职业子类包含历史别名 `烹饪与营养`，修行职业包括 `营养膳食`。全局内容策略明确禁止动物/食品原料和食品供应/生产体系，但上述历史目录别名仍存在。不能直接删除旧存档值；必须先核查 UI、新建、AI、NPC、岗位和世界生成入口，保留历史记录并阻止新禁用内容进入。

状态：EMPLOYMENT CONTRACT PRESENT / DEFINITION LIBRARY AND TREE NOT_ACCEPTED。

## 11. PRE-10 玩家多轮面试与录用

- `domain/npcJobSearchRules.ts` 只负责 NPC 候选搜索/匹配；明确不提交申请或创建雇佣。
- `domain/npcJobApplicationRules.ts` 生成 NPC 求职申请，`domain/npcJobEmployerReviewRules.ts` 对申请人技能、岗位、名额、雇主预算和 payroll commitment 进行确定性审核；成功 verdict 是 `invite_interview`，邀请被安排在之后时间。
- `services/npcJobEmployerReviewService.ts` 在 WorldTick 内执行雇主审核。
- `services/professionalService.ts#hireCharacterToFaction` 执行实际雇佣：稳定合同 ID、岗位/技能检查、雇主资金与一个月工资承诺、岗位名额、权威写入、Event/Readback。
- `FactionScreen` 有当前组织招聘岗位、面试/管理或申请相关面板，但没有证据表明 PRE 所要求的玩家专用一至三名面试官、最长七轮、多维策略/物品/资金/贿赂/投资、轮次评估、薪资议价完整流程已经落地。
- `domain/goalContractExamples.ts` 与 `domain/transitionSpecificationExamples.ts` 有 hire 的 Goal/Transition 合同示例；示例和 readiness 不等于新的生产面试流程。

状态：NPC SEARCH/APPLICATION/EMPLOYER REVIEW + HIRE CORE PRESENT；PLAYER MULTI-ROUND INTERVIEW NOT_ACCEPTED。

## 12. PRE-11 长时间巡航和世界同步

- `services/actionHandler.ts#advanceTimeAndWorldCore`：先推进游戏时钟，再按稳定顺序遍历人物；同步年龄、被动 EP、寿命/死亡、资源/工资/排班和多个 NPC WorldTick 行动。
- NPC WorldTick 任务包括悟道、读书、功法练习、工作班次、社交遭遇、NPC 求职和雇主审核；有每 Tick 的全局任务预算及各类独立上限。
- `domain/worldTickRuntime.ts` 定义 task/event 状态、依赖、重试、预算、每 Tick 任务数上限和 wake pass；事件日志可读回。
- `advanceTimeAndWorld()` 单次时间上限为 10 年；该上限是单次操作上限，不等于十年所有跨年事件已被证明与 1 小时/1 天分批推进严格等价。
- `actionHandler.ts` 的 story-cruise 会先生成多幕文本，通过全局内容策略与双模式规则校验后逐幕归档/加入故事，再推进对应世界时间并提交 TurnTransaction；失败时尝试回滚事务。

缺口：长跨度和短跨度等价性、Task budget exhaustion/Deferred 续跑、跨年工资和合同、角色死亡、任务幂等/重试、回滚后归档游标、真实浏览器长时间压力尚未完整验收。必须保留现有 Cruise 按钮和故事/情爱双模式流程。

状态：WORLD TICK AND CRUISE FOUNDATIONS PRESENT / LONG-HORIZON ACCEPTANCE NOT_ACCEPTED。

## 13. PRE-12 Append-only 历史仓库

- `services/storyArchiveRepository.ts` 有 worldId、generation、cursor、分块 page、segment/sequence/participant/time/source indexes、hash、分页、父代 prefix 可见性和 generation 压缩。
- `appendStoryArchiveSegments()` 校验重复和内容后再写；活动 manifest 使用 CAS/atomic storage；新 generation 先写不被引用的数据，最后切换 manifest。
- `TurnTransaction`/snapshot 和 SaveBundle 能保存归档 manifest/generation/cursor 引用；导入走预检、Archive Activation 和 atomic compare-and-write。
- 检索支持按 scene ID、character、world time 和 source reference；NPC 当前状态不需要装载全量正文。

缺口：World slot 独立导出/导入、跨代际引用、故障注入和真实浏览器 IndexedDB 压力、游标回滚与归档压缩的端到端验收仍需补齐。不要另建第二套历史仓库。

状态：STRONG FOUNDATION / FULL CROSS-SYSTEM ACCEPTANCE NOT_ACCEPTED。

## 14. 总体审计结论

R1 不是空项目，已经具备相当多可复用领域服务和世界运行机制。预备工程主要不是推倒重写，而是把已有基础补全到阶段文档要求的统一契约、闭环和运行证据。

当前明确的系统性缺口：
1. 功法潜力/运行等阶/熟练度单字段混用，影响学习、训练、NPC、学院、被动效果、战斗与 UI。
2. 功法效果类别/作用域/稀有度模板与全局可编辑库尚未统一。
3. 双修分流和女性专属基础已经存在，但 PRE-04 要求的完整场景数值闭环与回读未确认；原始流程必须保护。
4. 通用女性专属物品/功法使用权限尚未形成一个跨入口统一权威规则。
5. 职业定义、领地居民、公民身份、成员关系、雇佣、组织层级和多方治理仍是局部模型。
6. 玩家多轮招聘面试和议价流程尚未形成完整权威事务。
7. WorldTick/长时间巡航与 Append-only 归档具有较强基础，但长跨度确定性/恢复/真实环境压力尚未验收。
8. 最高内容策略在主要生成和执行路径已有实现，但历史目录残留旧食品相关职业类别；需要做无破坏的新增内容边界。

本审计不宣布任何 PRE 项目已 RELEASE_ACCEPTED。下一步必须按 PRE-01 至 PRE-12 的依赖顺序做单项差距关闭，并为每个子项提供原文需求 ID、代码修改、回归和真实运行证据。