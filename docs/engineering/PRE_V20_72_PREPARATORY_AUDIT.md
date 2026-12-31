# V20.72.0 前置预备工程 — R1 代码审计与实施登记

> **历史 R1 基线审计声明（2027-01-01）：** 本文记录早期 R1 代码差距，不是当前候选的完整状态，也不能覆盖后续已提交实现或当前重新发现的问题。当前候选以 `audit/pre-v20.72-final-remediation-20270101` 实时 API HEAD 为准；问题登记、原文要求和责任单元分别见 `PRE_V20_72_FINAL_REMEDIATION_ISSUE_REGISTER_2027-01-01.md` 与 `PRE_V20_72_PREPARATORY_REQUIREMENTS_COMPLETE_EXTRACTION_2027-01-01.md`。本文仅作历史差异参考，禁止按其中旧差距表重复建工。

> 状态：只读基线审计；此文档不代表任何预备工程功能已全部验收。  
> 基线：R1 `VN-Simulator-V20.73.72.4-R1-Root-Cause-Fixes-Candidate`。  
> 实际路线阶段：V20.72.0 前置预备工程。  
> 规则：双模式最高规则不可修改；原有流程只修复已证实的问题，不做无目的重构。

## 0. 审计原则和代码边界

1. 本仓库工作分支只允许以 R1 为代码源头。R2/R3 不能覆盖 R1；只能在明确的问题上逐段比较差异。
2. 先确定代码现状、调用路径、状态所有权、事务/事件/Readback、存档兼容和测试证据，再决定实现方案。
3. LLM / NPC 生成只提供候选；角色身份、组织身份、物品所有权、功法学习与修炼结果、招聘录用、世界状态变化必须由确定性领域规则和权威命令决定。
4. 所有开放域计算都必须产生有界的结构呈现，而不是伪造事实。证据不足、未知、冲突、超出范围、预算耗尽均为合法且可追踪的结果。
5. 对双模式、关系、角色生死/重置、历史回滚、功法性别边界和现有情爱交互入口设置保护性回归测试；没有证据证明原流程有问题，不改其本身。
6. 双模式规则与全局内容政策在系统提示、AI 生成、导入、模板、编辑器、NPC 自主生成、世界演进、持久化回读和 UI 展示各入口保持一致。任何新内容路径必须调用同一权威内容校验，不复制一套可绕开的弱校验。

## 1. 前置 12 项逐项差距登记

状态含义：**已具备基础** = 可复用实现存在；**部分实现** = 核心流程/模型存在但与目标有明确差距；**缺失或未证实** = 当前审计未找到完整的权威闭环；**保护项** = 用户明确要求现有流程不改。

| 编号 | 预备工程内容 | R1 已有证据 | 当前差距 / 主要风险 | 下一步审计或验收门槛 |
|---|---|---|---|---|
| 1 | 功法分类、通用模板、效果类型、稀有度和功能数值体系 | `domain/abilityCatalog.ts` 已有六大能力类别、子分类、十二阶/五品质书籍解析；`domain/techniqueRules.ts` 已有版本化效果 Profile 和技能效果校验；`domain/numericRulePack.ts` 有基础数值规则 | 当前目录仍把多种不同作用合并在较宽的子分类中；尚未证明各功法类别均有互斥的状态/主动/被动契约、稀有度区间、场景隔离和统一生成模板。主修心法/精神修炼只能状态的约束、双修标识不得战斗化需由领域层强制 | 逐类列出效果字段、场景适用域、数值公式、稀有度区间、互斥约束和生成入口；为所有旧 AbilityRecord 做兼容投影测试 |
| 2 | 功法潜在等阶、运行等阶、熟练境界及修为/精神双轨算法 | `AbilityRecord`、`addTrainingProficiency`、`validateAbilityLearning`、NPC 悟道/修炼、战斗执行均有实现 | 现有 `AbilityRecord.tier` 同时承担书籍等阶、学习门槛和当前运行等级；`toAbilityRecord()` 直接以 bookTier 初始化/提高 tier。精神训练与 NPC 精神修习的部分路径将修为 tier 当作成长上限，可能忽略独立 spirit tier。该处影响面最大，禁止直接改字段 | 建立全仓库读写点矩阵；明确旧存档迁移策略、当前 tier 投影期、技能栏/战斗/NPC/学院/悟道/效果重算读者；先定规则版本与黄金样本，再实施 |
| 3 | 统一功法库/编辑库、模板编辑、批量完善、势力共享 | `abilityCatalog.ts`、势力学院/图书馆 Offer 与购买/学习路径已存在 | 当前是多处书籍、势力课程/典籍、能力记录的衔接；尚未证实有全局统一的可编辑模板库、批量完善、版本锁定和势力共享的同一个来源 | 追查 Character/World/Asset 存档中书籍与能力定义的权威归属；新建模板库前先证明不会破坏现有书籍/势力 Offer ID 与存档 |
| 4 | 既有双修交互机制及数值 | 规则/入口已在 R1；`abilityRules.ts`、`abilityService.ts` 有女性 NPC 准入校验，`npcInsightRules.ts` 只给女性候选，`techniqueRules.ts` 检查双修功法女性专属标识；相关专项测试通过 | **保护项**。不重新设计双修面板、快捷入口、场景流程或当前性别边界。需进一步检查只有双修标识技能在对应场景生效，且不能影响战斗 | 只做场景隔离与性别边界审计；任何改动先加现有流程冻结测试，非必要保持零改动 |
| 5 | 女性专属物品/装备/功法标识和使用限制 | 情爱内衣/丝袜槽位有专门限制：`domain/equipmentRules.ts`、`domain/itemTransaction.ts` | `types.Item` 及已审阅的 v214/v215 扩展中未发现通用 `genderRestriction` 字段；现有校验聚焦特定情爱穿戴槽，不等同于一般女性专属物品的装备、使用、饮用、修炼和交易全入口限制 | 先逐一登记 Item 创建/导入/复制/交易/装备/消费/效果应用入口；建立统一物品性别可用性规则，数据缺失旧物品维持旧行为，禁止误伤既有物品 |
| 6 | 势力准入条件职业选项真实、有效、与资格规则一致 | `domain/factionAcademyRules.ts` 已有职业类别、子类、最低等级字段和资格解析；`FactionOrganizationEditor.tsx` 有编辑面板 | 组织默认准入策略按组织类型自动添加职业/技能要求；需核验 UI 是否始终展示实际目录项，以及泛称“职业”是否与能力类别混淆。现有 `life_profession` 最高 9 阶，与预备职业规则的生活职业五阶目标不一致 | 对 UI 选项、序列化、校验、默认策略、错误提示和旧存档做一致性矩阵；不得把无效类别默认为合法职业 |
| 7 | 领地居民/公民、政治组织成员、非领地团体成员、雇佣关系三分 | `v213ModelExtensions.ts` 已有 `memberCharacterIds`、`applications`、`jobApplications`、`enrollments`；`professionalService.ts` 有独立雇佣合同；`factionIdentityService.ts` 维护角色/职位链接 | 组织成员与就业已部分分离，但居民/公民/国籍/领地统治权尚未被证明是独立的权威身份关系。不能用一个 members 数组代替三种身份，也不能因雇佣自动授予公民身份 | 先构建关系类型和迁移映射；区分居民身份、政治成员、协会成员、职位/雇佣合同、负责人/控制人/所有权和历史身份 |
| 8 | 势力总部、跨层级分支、子公司、控制权与股权关系 | `Faction` 有 `headquartersFactionId`、`administrativeLevel` 等字段；层级校验在 `factionAcademyRules.ts` | 当前 `validateFactionHierarchy` 明确只允许协会两级总部/分部；不支持任意多层、公司子公司、跨地域/跨政权部署、多分部层级，也不能把指挥权/控制权/股权/主权合并 | 复用现有 Relation/Identity 结构，设计类型化、有方向、有有效期和证据来源的边；先读 readiness 与删除/重命名/迁移逻辑，不新建第二套关系权威库 |
| 9 | 职业编辑库、职业技能树、职业等级、性别/唯一/私人专属约束 | `types.Profession` 有雇佣合同基本字段，`domain/professionRules.ts` 将职业合同关联到具体技能 ID；有行业岗位定义与自动默认岗位 | 未发现全局职业定义库、技能树/转职路线、完整学习资源链、女性职业标识、唯一主角职业、私人服务对象/关系离职约束。当前 `life_profession` 是 9 阶，用户预备规格为五阶（初级至职业级） | 先把“职业定义”和“角色持有职业合同”分离；建立可复用模板与兼容映射；一切职业文本/材料/岗位受全局内容政策保护 |
| 10 | 面向玩家的多轮招聘/面试，评估与录用完整事务 | `FactionJobOpening`、NPC 求职申请、雇主审核规则与延迟面试邀请已有；`professionalService.hireCharacterToFaction` 有权威提交/工资能力检查 | 已审阅的 NPC 雇主审核只产生 invite_interview/deferred/rejected 与预约，不等于完成多轮面试录用。没有发现完整 1–3 面试官、1–7 轮玩家面试、策略/证据评估、薪酬议价和玩家专用破格路径的闭环。LCSE `profession.hire` 当前在 Registry 为 SHADOW_ONLY / productionWriteEnabled=false | 不可简单将 Shadow 改成生产。先建立面试事态、评估证据/状态、候选雇佣契约；最终录用只能走既有专业服务的事务和 readback，NPC 仍严格守门槛 |
| 11 | 长时间巡航并同步世界/NPC/关系/事件推进 | `advanceTimeAndWorld()` 是权威时间命令，最大单次 10 年；世界 Tick、排班、薪酬、NPC 训练/悟道/雇主审核等已集成 | 已有推进底座，但文档要求长跨度事件概述、角色经历、世界大事件与多子系统同步；仍需验证十年跳跃的预算、补算、重复任务/遗漏任务、跨年份结算和失败恢复。用户要求保持当前 Cruise/双模式流程 | 保持入口/交互不变，建立从小步累积到大跨度推进的等价性测试；核验跨年薪资、NPC 年龄、任务生命周期、排班、归档和回滚 |
| 12 | 世界独立的 Append-only 历史仓库、Generation/Cursor、证据检索 | `services/storyArchiveRepository.ts` 已有 generation、cursor、分块、索引、hash、分页、祖先窗口、压缩与旧版迁移；`v375-story-archive-generations` 通过 | 此项有较完整基础，不能另造第二归档系统。还需核对新世界切换、TurnTransaction 快照、世界槽位引用、回滚游标、导出完整性、NPC 摘要引用等跨系统闭环 | 做故障注入与回归：generation 切换失败、manifest CAS、rollback 游标、分块损坏、旧存档迁移、按角色/时间/来源引用检索及 world isolation |

## 2. 已确认的高风险根因候选（尚未作为缺陷修复）

### 2.1 功法等级字段语义耦合

- `domain/abilityCatalog.ts#toAbilityRecord` 将 `definition.bookTier` 写入 `AbilityRecord.tier`。
- `domain/abilityRules.ts#validateAbilityLearning` 同时用该 tier 判断悟性、类别范围和修为门槛。
- `domain/abilityRules.ts#addTrainingProficiency` 又用同一个 tier 表示当前掌握等级，并限制修为等级。
- `services/abilityService.ts#trainAbility` 的玩家训练和 `domain/npcPracticeRules.ts` 的 NPC 练习均传入修为等阶；精神修炼候选需要独立使用精神等阶。
- `domain/npcInsightRules.ts#resolveNpcInsightCandidate` 的当前候选等级由 cultivationTier 与 enlightenmentTier 的最小值决定，精神功法候选也需核对精神自身等阶。
- 该字段被技能 UI、战斗效果、NPC、学院、保存、升级和合成路径共同读取。必须先完成全读写点表和存档迁移设计，之后才能拆分 potential/book rank 与 runtime rank。

### 2.2 女性专属物品边界不完整

- `domain/equipmentRules.ts` 的现有硬约束针对情爱内衣/丝袜槽。
- `types.Item` 尚未发现通用性别限制契约。
- 不能只在 UI 隐藏按钮；需在物品创建、获取、交易、装备、使用/消耗和效果应用的权威服务中拒绝非法主体。旧存档字段缺失时保持历史语义，不能默认为女性专属。

### 2.3 组织身份及组织层级仍是局部模型

- 当前成员、雇佣、职位、负责人、所有者、控制人信息已有不同字段和服务。
- `validateFactionHierarchy` 仍明确限定协会两级；不能通过简单放开层数解决，需要有关系类型、边方向、作用域、时间、控制权和股权占比，并支持一致的删除与迁移策略。
- 任何新增国籍/居民关系不能从旧 `Faction.members` 直接推断成已确认公民身份。

### 2.4 招聘/面试是招聘闭环，不是文案生成问题

- NPC 雇主审核只产生审查结果和面试预约，不直接创造雇佣事实。
- `professionalService.ts#hireCharacterToFaction` 已有权威写入和回读，但 LCSE registry 保持 Shadow-only。
- 玩家招聘流程要单独建模为有生命周期的事态与证据评估；通过后仍调用唯一的权威 hire 命令，不能由模型或场景文本直接“宣布入职”。

## 3. LCSE 应用层设计约束

- **统一元逻辑层**：结构指称、结构身份、必要条件、关系成立、运算成立、变化合法、目标结构契约和输出对应验证；贯穿全程，不等同于单一“输入检查器”。
- **领域运算层**：功法、人物、社会组织、职业、招聘、地图、市场、生产等各自拥有版本化规则。领域规则不可随意塞入元逻辑层。
- **结构运算单元**：以 `Nmind = (S_in, F_op, S_out, Context, Contract, Evidence, Trace, Status)` 为概念参照；每个具体运算必须有输入/输出结构契约、作用域、前后置条件、证据和轨迹。
- **ThinkGraph**：串行、并行、分支、迭代和合并只由语义依赖允许；不得因流程图能够并行就任意并行，不得无规则合并冲突结果。
- **开放域**：优先在明确世界/角色/组织/时间/地点局域范围内求解；临时局域结构必须标记范围、证据、失效条件和更新规则；新证据推翻前置时必须失效并重算。
- **Presentation**：输出不仅是 Answer，也可以是局域结构、候选集、不完整、冲突、无效、超域和资源不足状态。结果对象可以唯一呈现，不等于现实事实已知或答案唯一。
- **事实写入**：AI proposal → domain validation → permission/permit → deterministic command → transaction/event → readback → projections/memory/narrative。文本生成成功不等于世界状态变更成功。
- **NPC 自主**：按身份/能力/资源/关系/信息边界/目标/任务与记忆约束生成候选，再由确定性领域操作验证并写入。不得把拟合主体设计说成已实现真实意识。

## 4. 实施顺序与阶段交付门槛

阶段仍属于 V20.72.0 前置预备工程；以下为依赖顺序建议，不改变原始 12 项的范围：

1. **规则冻结和来源清单**：双模式、全局内容策略、关系/死亡/重置、时间推进、归档与交易/所有权的保护用例。
2. **功法领域语义冻结**：先完成 1、2 的公式、标识、场景作用域和旧存档映射；再逐步实现统一目录/编辑库（3）。
3. **通用性别边界（物品/功法/职业）**：设计单一政策与权威拦截点，避免分散的 UI-only guard。
4. **组织关系和职业模型**：居民身份/成员/员工分离；多级组织关系；职业定义/个人职业合同分离。
5. **面试/录用闭环**：新增玩家事态与评估结果，复用唯一权威录用事务。
6. **世界长跨度与归档验收**：保留 Cruise 入口，做时间等价性与 archive generation 的压力/恢复测试。
7. **统一验收与预备阶段版本封存**：所有 12 项逐项对照原文；所有内容入口通过双模式/全局内容策略；完整安装、typecheck、production build、聚合测试分批执行、浏览器 E2E、旧存档迁移、回滚与数据完整性通过后，才标记预备阶段可交付。

每项改动采用独立小提交和单项变更记录。任一保护用例失败、旧存档丢数据、Readback 与预期不符、双模式/内容策略有漏口，立即停止该子项并回退到最近一个可验证提交。不能把一个未验证的大合并当成阶段版本。

## 5. 当前验证状态

已通过的 R1 专项测试组（未改动基线）：

- `test:v235-global-content-policy`
- `test:v239-dual-mode-preservation`
- `test:v335-technique-runtime`
- `test:v338-npc-insight-rules`
- `test:v356-npc-job-search`
- `test:v357-npc-job-application`
- `test:v358-faction-organization-repair`
- `test:v360-spirit-progression`
- `test:v363-startup-recovery-safety`
- `test:v371-faction-membership-confirmation-ui`
- `test:v375-story-archive-generations`
- `test:v376-lcse-l0-authoritative-boundary`
- `test:v382-legacy-idb-archive-object-compatibility`
- `test:v383-persistent-storage-legacy-object-runtime`
- `test:v384-ability-service-store-api`

其余限制：

- 完整聚合 `npm test` 执行超过当前运行时上限，在 `test:v212-domain` 附近被中止；单独执行该组通过。不能标记整套测试通过。
- `npm run typecheck` 因缺少未安装依赖中的 Vite 类型失败；`npm run build` 因 `vite` 未安装而失败。
- R1 源包没有可确认的 lockfile；隔离副本尝试安装依赖时因网络 DNS `EAI_AGAIN registry.npmjs.org` 中止，不能声称干净安装成功。
- 尚未完成浏览器实机、Windows E2E、十年巡航压力、真实旧存档迁移与视觉/交互验收。

## 6. 仓库状态与源代码导入限制

当前 GitHub 默认分支 `main` 只有 `LICENSE`；预备工程工作分支为 `work/pre-v20.72.0-preparatory-r1`。工作分支当前已有基线/路线状态文档，但**R1 的完整源代码尚未导入仓库**。本文件为审计记录，不代表代码版本已经在 GitHub 可构建。

当前连接器提供逐文件文本写入以及 Git blob/tree/commit 能力，但没有在此工作流中发现可直接从本地容器批量上传完整二进制 ZIP/目录树的动作。不能将仅有一份文档的分支冒充游戏源码仓库，也不能因为用户授权就跳过源代码完整性核验。继续实施前必须建立完整、可校验的 R1 源文件同步路径；同步前所有本地审计与实验都必须在独立工作副本中，保留未修改 R1 归档。

## 7. 当前结论

R1 已有大量可用的领域机制和 LCSE 部件，不应推倒重建。当前已确认的优先设计问题是功法等级语义耦合、精神等阶部分路径混用、通用女性专属物品规则缺口，以及组织/职业/招聘目标模型与现有局部实现之间的差距。归档系统基础较强，应以验证和补强为主。此结论是预备工程审计结论，尚非功能实现或交付验收。
