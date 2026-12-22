# VN Simulator 统一世界架构与工程决策

状态：目标架构与实施约束；不代表当前代码已全部实现。

## 1. 核心架构原则

### AD-001 世界模拟核心独立于引擎

世界实体、规则、身份、关系、时间、命令、事件、回读和存档属于引擎无关领域内核。React 浏览器、Godot 和未来 UE5 仅是客户端/表现适配器，不得各自维护一套世界事实。

统一接口：
- Command：玩家、NPC、模拟器或系统提交的有类型操作。
- Query：只读权威状态和领域投影。
- Event：已提交的领域事实变化。
- Readback：执行后从权威来源读取并验证结果。
- Save：世界快照、事件水位、归档引用和可迁移数据。

### AD-002 同一世界事实单一权威来源

UI、AI、地图颜色、日志、角色卡片和场景文字都是投影/呈现，不拥有世界事实。身份、状态、关系、所有权、控制、资金、库存、位置和历史必须有明确领域 Owner。

### AD-003 统一结构外层，领域模型保持分离

所有对象共享身份、结构版本、生命周期、来源和关系等外层契约；Character、Item、Ability、Building、Company、Vehicle、Market、ResourceNode、Territory 等仍保留自身 Schema 与领域规则。禁止建立万能数据大表或把所有资产简化为普通 Item。

### AD-004 AI 提议，领域规则执行事实

AI 可以提出意图、人物/地点候选、职业/产业候选、行动计划、对话和叙事。身份、权限、资源、数值、资格和事态完成均由确定性领域规则和权威命令决定。

## 2. 分层职责（从路线图与 LCSE 文件收敛）

### L0 世界元逻辑与规则注册
- 统一的结构运算基本约束、规则身份、规则版本、作用域、优先级、证据状态和生命周期。
- 逻辑结构还原、结构身份、范畴边界、必要条件、关系成立、运算成立、输出目标契约。
- 是共同结构计算的基础，不是单一执行前 Boolean Validator；但也不把所有领域规则塞成一套巨大公式。

### L1 结构对象与身份
- WorldStructure 外层、Identity Contract、稳定 ID、谱系、P_id、版本、生命周期、来源。
- 明确实体、关系和投影的区别。

### L2 领域权威状态
- Character/NPC、Ability、Inventory、Combat、Economy、Profession、Organization、Faction、Map/Spatial、Market、Production、Resource、Time 等 bounded contexts。
- 每一类事实只有一个权威写入入口。

### L3 确定性领域规则
- 功法/成长、战斗、物品/制作、工资/交易、市场/生产、旅行、领地治理、资源恢复等纯规则或确定性领域服务。
- 配置化、版本化、可回放、可测试；不得依赖 UI 或 LLM 得出权威数值。

### L4 LCSE 结构约束和计算治理
- P_id、P_exec、P_task；结构还原；五要素按需补全；关系/依赖图；证据状态；规则位阶；复杂度分流；SIR；独立 Checker；Permit；风险与预算门控。
- 低风险操作走轻量路径，高风险/跨域/开放域任务按条件升级。

### L5 应用用例与命令执行
- 玩家、NPC、WorldTick 统一通过 Command Gateway；用例管理事务范围、幂等、权限、领域规则和失败语义。
- 保留现有领域权威服务，不让 LCSE 或 AI 直接写 Store。

### L6 世界模拟运行时
- WorldClock、Tick、Scheduler、EventTask、NPC LOD、市场结算、组织模拟、天气、资源再生、离线追赶、模拟预算与恢复。
- 时间区间、规则版本、输入快照、随机种子、结果必须可记录。

### L7 AI 语义、认知与规划服务
- Provider Adapter、意图理解、候选结构、NPC 计划、叙事生成、记忆检索、静默加工。
- AI 输出候选和解释，不提交权威世界事实。

### L8 事务、事件与持久化
- Command Journal、DomainEvent Journal、TurnTransaction、Snapshot、Outbox、Idempotency、Saga/补偿、Replay、Recovery、Save Bundle、Archive Generation/Cursor、Migration。

### L9 表现客户端
- React/浏览器、Godot、UE5。负责 UI/输入/地图可视化/场景/角色/动画/音画，不拥有规则事实。
- Godot/UE5 通过稳定的 Command/Query/Event/Readback/Save 适配器接入。

> 该分层是职责边界，不要求部署成多个微服务。优先保持模块化单体。

## 3. 结构运算单元和开放域处理

建议每个需要结构化推演的任务携带：
- 输入结构和目标结构；
- 目标/任务契约；
- 范畴与局域作用范围；
- 必要关系和依赖；
- 规则版本和执行条件；
- Evidence/Provenance；
- 输入快照版本；
- 计算预算/截止时间；
- Trace；
- Status。

开放域问题优先在当前世界、角色、组织、地点、时间、任务构成的局域结构中求解：
1. 锚定目标与对象；
2. 确定局域边界、信息可见性和适用条件；
3. 建立必要结构和关系；
4. 补足必要证据，不自动填造未知事实；
5. 对候选分支作依赖/约束/风险判断；
6. 保留 UNKNOWN、CONFLICT、OUT_OF_SCOPE、RESOURCE_LIMIT、DEFERRED 等状态；
7. 新证据改变局域结构时失效相关结果并增量重算；
8. 只有经领域验证和执行后回读，才改变世界状态。

有限域内的唯一结果或最小表示，不等同于开放世界的绝对唯一真理。不得将理论结论越界泛化。

## 4. Nmind / ThinkGraph / 事态 / NPC 自主代理

### Nmind 工程参照

以结构化运算单元表达输入、运算、输出、上下文、目标契约、证据、轨迹和状态。每个运算均需声明输入/输出契约、范围、前后置条件和资源预算。

### ThinkGraph

支持串行、并行、分支、迭代和合并；仅由语义依赖决定并发。冲突不能无条件合并，需保留证据与状态。

### NPC 代理闭环

Perception → Knowledge/Memory Boundary → Need/Goal Assessment → GoalContract → Plan → Candidate Action → Rule/Permission Validation → Command → Transaction/Event → Readback → Feedback/Memory → Reassessment。

NPC 自主性是模拟代理，不声称真实意识。NPC 自身边界由身份、能力、资源、关系、记忆、权限、可见信息和目标约束。

### 算力分级

- 快速通道：状态查询、低风险确定性计算、已有规则匹配、紧急安全动作。
- 深度通道：跨领域、多人物、多约束、未知关键证据、高风险、长时间旅行/组织/生产/战争规划。
- 快速结果必须可由后续深度处理继承；不重复无意义计算。
- 后台静默处理必须有 budget、deadline、priority、cancellation、wake-up 和停止规则。
- 深层自省只能在隔离实验环境中提出策略版本；身份根、元规则、权限、审计和执行网关不得由 NPC 自改。

## 5. World Runtime / Tick / 时间和空间

- 保留现有 WorldClock、Scheduler、WorldTickRuntime 和 LOD；渐进扩展而非另建第二套。
- REAL_TIME、HIGH_FREQUENCY、NORMAL_TICK、LOW_FREQUENCY、BACKGROUND_BATCH 分层。
- 每个 Tick 记录时间范围、ruleset、输入快照、随机种子、任务游标与结果。
- 旅行、工作、交易、生产、工资、关系、人口和资源由统一权威世界时间驱动。
- 长跨度巡航与小步推进需通过等价性、幂等和故障恢复测试。

## 6. 地图与世界身份

必须独立建模：
- Spatial Graph：空间节点、路径、距离、地形、房间和通行条件。
- Territory Graph：法理所有者、实际控制者、主权、占领、宣称、税权、治理。
- Organization Graph：势力、宗门、企业、学校、部门、军团、成员、组织隶属。

三者不能互相替代。Map UI 是投影，不是地图/领地事实的权威来源。地图生成必须可重现，增量拓展需要新结构事件及验证。

## 7. 统一资产结构但保持领域生命周期

统一 Asset Registry 可登记：
Personal、Item、Building、Property、Vehicle、Equipment、Business、Financial、Infrastructure、Territorial、Celestial 等资产类别。

每类应分清法律所有权、控制权、保管权、使用权、经营权、位置、价值、状态、交易限制与来源。建筑、房产、车辆、企业、股票、飞船、星球不应被简化成同一种普通物品。

## 8. 经济/产业/社会因果链

生产链：
Resource → RawMaterial → Processing → Facility/Equipment → Labor/Profession → ProductionJob → ProductBatch → Inventory → Transport → Market → Buyer → Ledger/Ownership Transfer。

世界自进化链：
真实需求 → 产业缺口 → 职业候选 → 技能/资格 → 教育/课程 → 人才 → 招聘/生产 → 商品/资产 → 市场供需 → 组织/人口/关系变化 → 新需求。

激活新职业/技能/物品/产业需要需求、可行生产/服务、必要材料设施技术、消费者/使用者、资格体系、规则验证和经济可行性，不能由 AI 直接创建世界事实。

## 9. 技术决策记录（ADR）

| ID | 决策 | 约束 |
|---|---|---|
| ADR-001 | R1 是唯一代码源基线 | R2/R3 不替代或整包合并 |
| ADR-002 | 双模式最高规则不可修改 | 所有内容入口统一执行 |
| ADR-003 | 当前阶段为 V20.72.0 前预备工程 | 完成 PRE-01—PRE-12 才进入 V20.72 |
| ADR-004 | 潜力等级与运行等级分离 | 高潜力功法可学/持有/装备；角色等级限制运行等级，不限制潜力持有 |
| ADR-005 | 统一世界内核独立于引擎 | React/Godot/UE5 均为表现客户端 |
| ADR-006 | AI 不得决定权威事实 | 领域规则/Command/Transaction/Event/Readback 负责 |
| ADR-007 | LCSE 按风险与复杂度分层 | 普通操作不全部做重型 SIR |
| ADR-008 | 归档与结构化当前状态分离 | Append-only 历史 + 结构摘要/证据引用 |
| ADR-009 | 资产统一登记但领域类型独立 | 不把所有资产当 Item |
| ADR-010 | NPC 自主性是受限代理模拟 | 不将拟合表述为真实意识 |
| ADR-011 | 阶段交付必须有真实运行证据 | 不以文档、接口或单元测试冒充完整版 |

## 10. 禁止的架构错误

- 第二套身份/关系/经济/存档/命令/事务系统与现有权威并行而无迁移策略。
- 让 React/Zustand、AI Provider、Godot 或 UE5 成为权威状态来源。
- 让 AI 叙事直接创建资金、物品、职业、领地、资源或关系事实。
- 让影子评估器冒充生产执行内核。
- 让普通点击都调用重型 LCSE 求解造成预算失控。
- 将 UNKNOWN/CONFLICT 自动压成 TRUE/FALSE。
- 把地图图像当作位置/领地数据。
- 把建筑/公司/股票/星球/飞船全部作为普通 Item 生命周期。
- 未经调用链与存档审计，直接更改已有业务字段语义。
