# LCSE 理论—工程—VN Simulator 游戏转化规范

版本：1.0。性质：工程转化约束，不代表完整 LCSE Runtime 已实现。

## 1. 项目目的与适用范围

VN Simulator 是唯一产品目标。LCSE 只在能够改善世界模拟、NPC 自主、事实一致性、开放域推理和长期演化的范围内工程化使用。不得将本项目变成中间件演示、理论证明项目或无目的的架构重写。

所有工作遵循：理论定义 → 明确工程契约 → 游戏领域操作 → 权威状态变化 → 测试、回放和真实运行证据。

必须区分三个层级：
- 理论层：结构、身份、关系、逻辑迫使性结构还原、局域结构、Nmind、ThinkGraph、Event、唯一性/完备性/确定性/最小性等概念和证明义务。
- 工程契约层：Structure/Entity、Identity、Goal/Task、Relation、Transition、Evidence/Provenance、RuleProtocol、SIR、事务/事件/回读/存档契约。
- 游戏运行层：人物学习功法、NPC 入职领薪、企业生产、角色旅行、势力领地变更、市场交易、WorldTick 资源变化等实际权威操作。
只有第三层出现可验证状态变化，才能称 LCSE 已进入游戏运行。

## 2. 资料顺序与版本关系

必须结合《爱与存在——逻辑迫使性结构存在论 V1.0》七个顶层部分。第 1 部分内部包含 1—8 次解构，不可与七个顶层部分混淆。特别区分第 4、5、6、7 部分：第 5 部分是开放域问题计算本质初步论证；第 7 部分是唯一性、完备性、确定性、最小性的进一步核心本质论证，不是“第七次解构”。

术语边界必须固定：
- **逻辑迫使性结构存在论（LCSE Theory）**：基础本体论，回答结构、身份、关系、存在与逻辑迫使性等根本问题。
- **逻辑迫使性结构还原体系**：底层元逻辑/结构还原方法，给出对象锚定、边界、必要条件、证据和还原流程。
- **逻辑结构运算体系**：构建在前两者之上的结构原生计算与执行模型，负责有类型的结构变换、证据验证、证书和执行回读。
三者相互依赖但不是同义词；不得把基础本体论直接叫作计算内核，也不得把计算模型倒置成还原体系本身。

第一部分“逻辑迫使性结构还原体系”要结合标准还原流程及局域结构、暂时性局域本体、非判定、悖论、多结构等条件分支。第六部分算力思维架构、中间件、虚拟意识体拟合均需作为一个整体理解。

中间件版本：早期 V0.1 方案曾将语义判断高度交给 LLM；后续 V0.2 引入更明确的 P_id/P_exec/P_task、证据闭包、SIR、Permit、Readback、Saga、Replay。V5 DEV-0.17 是旧软件候选，不是最新开放域理论，也不是生产级世界内核。较新的理论边界优先于旧版中间件假设。

## 3. 统一元逻辑：贯穿全生命周期

统一元逻辑不只是 AI 输出前的一次 Boolean Validator。它为所有结构运算提供共同标准：
1. 对象/目标/事件/地点/时间锚定。
2. 范畴、边界、适用域和当前主体的可观察范围。
3. 结构身份与连续性。
4. 必要结构、属性、关系和依赖的识别。
5. 操作对该结构与当前状态是否适用。
6. 状态变更的前置条件、权限、资源、不变量和任务约束。
7. 目标结构构造与执行结果对应。
8. 证据、来源、版本、未知与冲突。
9. 命令执行、权威事实提交与 Readback。
10. 新证据导致的结论失效、局域结构更新和增量重算。

它是共同结构计算基础，不是把功法、战斗、经济、职业、旅行、领地和资源规则全部塞进万能求解器。各领域仍由确定性领域规则负责。

## 4. 约束层次与证据状态

- P_id：对象身份及同一性约束。
- P_task：当前目标、必须条件、预期结果和任务边界。
- P_exec：当前操作的执行条件与合法性。
- P_env：环境条件。
- P_obs：当前主体能够观察/获知的范围。
- Authorization/Permit：调用者是否有权执行。
- Domain Rules：具体领域的数值、因果和业务约束。

不得把这些混为一个 valid 布尔值。人物身份合法，不代表交易被授权；候选计划存在，不代表工作已经完成；叙事文本不等于世界事实。

证据必要时保留 TRUE、FALSE、UNKNOWN、CONFLICT 四态。UNKNOWN 与 CONFLICT 不等于 FALSE；缺字段不能被当作允许补造事实。Hash 只能证明给定假设下字节完整性，不能证明来源真实、身份可信或操作有权限。

操作结果应有可区分状态，例如 ACCEPT、TYPE_ERROR、PRECONDITION_FAILED、IDENTITY_BREAK、TASK_CONSTRAINT_FAILED、INSUFFICIENT_EVIDENCE、EVIDENCE_CONFLICT、UNAUTHORIZED、STALE_VERSION、OUT_OF_SCOPE、RESOURCE_LIMIT、DEFERRED、EXECUTION_FAILED、READBACK_MISMATCH、UNKNOWN。

## 5. 结构还原和开放域局域分支

正常流程先锚定对象及精度、确定范畴与边界、提出候选要件、区分必要条件与可替代属性、检验必要性与替代解释、在声明范围内检查完备性、绑定证据与版本。只有目标确实包含多个独立稳定结构时，才进入关系图推演。不是每次 NPC 思考或玩家点击都调用全部分支。

暂时性局域结构仅当常规流程已经正确执行、客观信息边界确实存在、且局域范围/假设/证据/未知/失效条件能够明确声明时才可使用。局域结构不是补造出来的完整世界，只支持其范围内有效的结论。

非判定性分支仅针对目标结构自身身份无法按常规方式穷尽划分时启用，不得扩成全域 A/非A 判定。悖论分支只呈现冲突拓扑并保留相冲突证据，不得擅自改变真值。多结构分支只有在多个稳定指称真实存在时才启用。跨域任务需声明所有受影响 bounded contexts 和依赖；语义上需串行的操作不能因流程图可并行就并行。

确定性不等于全知。合法结果可以是已知事实、局域结论、候选集、未知、冲突、超域或预算不足。证据不充分时不得声称开放世界问题已有唯一正确答案。

## 6. Nmind、ThinkGraph 与 Event

N mind（原文 Nmind）是原子结构运算参照：输入结构、运算、输出结构、上下文、契约、证据、轨迹和状态。

ThinkGraph 组织多个运算单元的串行依赖、允许的并行分支、迭代反馈、回溯和合并；合并必须有明确冲突规则、执行预算和回放要求，不是普通 UI 流程图。

Event 是有稳定身份和生命周期的目标事态，包含目标结构、必需/可选条件、路径依赖、时间线、证据、进度和完成/失败/取消/暂停/重规划状态。同一 Event 的核心意图不得悄悄改变；核心目标变化时应结束或 supersede 旧 Event，并创建有链接的新 Event。路径参数可根据新事实重规划，但不能改变目标核心。

这适用于 NPC 招聘、雇佣、生产订单、旅行、修炼、势力治理、战争任务和资源采集。

## 7. 算力思维与 NPC 自主代理

概念上分三层：
- 机制/规则内核：固定、版本化的规则、类型、算子、调度、权限；NPC 不得修改。
- 静默/后台处理：感知预处理、证据检索、记忆关联、预测、候选目标、风险扫描与备选计划；只产出候选，不提交世界事实。
- 显化/决策工作区：当前目标、候选路径、未决冲突、决策和解释；最终仍需经过领域验证和权威命令。

NPC 闭环：Perception → Knowledge/Observation Boundary → Memory Retrieval → Need/Goal Assessment → GoalContract/Event → Plan/ThinkGraph → Candidate Action → P_id/P_exec/P_task + Domain Rules → Authorization → GameCommand → Transaction → DomainEvent → Readback → Feedback/Memory → Reassessment。

NPC 自主受到身份、角色、技能/资质、金钱/库存/资产/时间、关系、承诺、可见信息、记忆、地点、环境、权限、组织职责、目标优先级、截止时间和风险预算约束。NPC 不得知道没有观察或获知的远方事实。

“虚拟拟合性自发独立意识体”只作为自主代理模拟的设计参考，不证明真实主观意识。自省只能在隔离实验环境提出候选策略版本，不能修改身份根、世界元规则、权限或执行门禁。

快速路径用于低风险查询与确定性操作；深度路径用于跨域、多主体、高风险和复杂规划，并继承快速路径的结构结果。B_path 是随任务事实变化而更新的可接受路径边界。后台任务必须有预算、优先级、截止时间、取消和唤醒条件。

## 8. DEV-0.17 中间件实际能力与限制

实际源码包含 Python/FastAPI/SQLAlchemy/PostgreSQL 服务脚手架、有限域 DSL 0.1 参考实现、P(S) 示例求解器、SIR/RuleProtocol 校验、Proof Bundle、合成 Evidence/Approval/Permit、本地 SQLite Governance、Fake Provider、Readback/Saga/Outbox 和离线 Replay。

但源码和 README 明确限制：engine.py 是 bootstrap integration facade，不是完整生产内核；独立 DSL Checker 校验 normalized AST 结构/类型但复用参考 normalizer，不是独立完整 parser/compiler；Fake Provider 仅测试使用；G2 PostgreSQL RLS/read-only/negative-write 未实测；G3 102 个字段语义仍为 OPAQUE_UNMAPPED，无领域 owner signoff、无 canonical domain schema；G7 Offline Replay 不代表 Shadow/Canary 准入；PRODUCTION_GA 和 STRICT_SIMULATED_GA 都未宣称。

DEV-0.17 只能借鉴结构化 SIR、证据、独立检查、Permit、幂等/版本检查、Readback、Saga、Replay 和渐进 Adapter 迁移模式。不得整套照搬旧服务栈、数据模型、Fake Provider 或有限域证明到游戏中。

## 9. 当前 R1 的游戏化集成边界

优先复用并逐步对齐现有 GameCommand、DomainEvent、TurnTransaction、DomainEventJournal、权威变更入口、WorldClock/Scheduler/Tick、NPC Agent、关系权威服务、战斗、库存、经济、职业、势力、SaveBundle、Story Archive 和现有 LCSE RuleProtocol/SIR/readiness/shadow 路径。保持模块化单体，不提前拆微服务。

渐进接入顺序：
1. 只读盘点当前 R1 schema、来源字段、权威 Owner、真实调用链和存档兼容。
2. 只读结构 Adapter，仅生成类型化快照和证据引用，不改业务行为。
3. Shadow 验证，与现有领域结果并跑，不写入、不改变玩家行为。
4. Replay / Differential 验证，在冻结案例中对比旧权威结果与结构检查结果。
5. 在一个低风险、有回退方案的 bounded domain 中受控接入。
6. 按 PRE 要求逐个扩展。Shadow 通过不能自动开放通用生产写入。

特别区分 services/lcse/kernel.ts 的生产治理链和 domain/lcse/domainOperationKernel.ts 的 shadow/readiness 路径。两者都不能在缺少实际游戏接入证据时宣称为完整开放域统一 Runtime。

## 10. 游戏领域映射目标

| 领域 | 结构/契约 | 典型问题 | 权威结果路径 |
|---|---|---|---|
| 人物/NPC | Character Identity、Profile、Memory、Observation、Goal/Event | 是否为同一人？NPC 能知道什么？可执行何种目标？ | NPC Command → Domain Rule → Transaction/Event → Readback |
| 功法 | 定义、潜力/运行等阶、熟练、资格、效果作用域 | 能否学习/持有/装备？当前能运行几阶？能在哪个场景产生效果？ | Ability Service / Technique Rules → State → Projection/Readback |
| 职业/雇佣 | Profession Definition、Opening、Application、Interview Event、Contract、Schedule | 是否满足岗位条件？是否真正签约入职？ | Professional Service → Transaction/Event → Contract/Payroll Readback |
| 组织/势力 | Identity、Membership、Role、Rank、Ownership、Control、Governance | 是会员、员工、所有者还是公民？谁控制什么？ | Faction/Identity Service → Command/Event → Projection |
| 物品/资产 | Definition/Instance、Lot、Ownership、Custody、Use Rights | 所有权和使用权分别归谁？ | Inventory/Asset Transaction → Readback |
| 地图/领地 | Spatial Graph、Territory Graph、Organization Graph | 在哪里？谁拥有、控制或治理？ | Map/Territory Command → Event → Readback |
| 旅行 | Travel Contract、Route、Transport、Time、Location Transition | 路径可行吗？时间是否经过？真实到达了吗？ | Travel State Machine → World Clock → Position Readback |
| 战斗 | Session、Participants、Round、Skills、Costs、Result | 参战者和技能是否合法？是否只结算一次？ | Combat Executor → Transaction/Event → Readback |
| 市场/生产 | Market、Product、Lot、Recipe、Job、Facility、Ledger | 供给是否真实？投入是否消耗？资金/所有权是否变动？ | Economic Command → Ledger/Stock Events → Readback |
| 时间/资源 | WorldTick、Schedule、ResourceNode、Capacity、Weather | 推进了哪个时间窗口？资源是否在容量内变化？ | Scheduler/Tick → Deterministic Systems → Event/Readback |
| 历史归档 | Archive Generation/Cursor、Segment、Evidence | 叙事引用是否有已提交事实？是否属于当前世界代际？ | Append-only Archive → Cursor/Generation → Readback |

这是一张目标映射表，不表示 R1 当前所有领域都已具备完整契约。

## 11. 双模式最高规则与绝对内容策略

不可修改的双模式最高规则高于所有游戏元逻辑和领域规则。NPC、AI、编辑器、模板、生成器、导入、地图、物品、职业、生产配方、记忆和叙事均不得绕过禁止内容。局域结构不得成为编造禁止内容或制造例外的理由。

遇到规则冲突/未知不能削弱最高禁令。按规则要求 fail closed。保留原有双模式分流与交互流程，本文件不授权更改它们。

## 12. 不得宣称

- 七个理论部分都已成为机器证明的定理。
- 有限域 P(S) 证明了任意开放世界事实。
- 旧 V5 middleware 已是完整统一结构计算引擎。
- Fake Provider 结果是真实外部执行。
- OPAQUE_UNMAPPED 字段已经具备领域语义。
- 本地 Replay 测试证明了生产部署。
- NPC 功能拟合证明真实意识。
- 仅有接口/类型/架构图就代表能力已经实现。

## 13. 后续研究与工程任务

- 完成 R1 现有 LCSE kernel、SIR compiler、checker、readiness 和 shadow operation 的代码级盘点。
- 将 PRE-01 至 PRE-12 映射到精确文件、函数、命令、事件、回读和存档投影。
- 定义一个复用现有身份/命令而非平行状态库的最小类型化 Game Structural Contract / Nmind / Event。
- 决定哪些游戏操作只需普通确定性校验、哪些需领域结构检查、哪些需 SIR/独立 Checker/显式授权。
- 建立有限域游戏开放结构原型，使用 NPC 观察/知识边界和世界事件，测试 UNKNOWN、CONFLICT、局域作用范围与证据失效。
- 预备工程全部验收前，不得进入 V20.72.0。

## 14. Current source-code audit checkpoint (2026-12-31)

This section records source-confirmed status for continuity. It supplements the normative constraints above; it does not claim the full LCSE Runtime is complete.

### 14.1 Unified meta-logic and structural computation

- `domain/lcse/unifiedMetaLogicBoundary.ts` is connected to the authoritative GameCommand path as a common L0 pre-execution/result-correspondence boundary. It checks shared identity, scope, evidence and result correspondence; it does not replace combat, profession, economy or other domain rules, grant Permit, or write stores.
- `domain/lcse/structuralComputation.ts` supports `FINITE_CLOSED`, `LOCAL_OPEN` and `OPEN_DOMAIN`. Open scopes require an explicit unknown boundary. Results retain `globalCompleteness: false`; local evidence closure never implies global completeness.
- Open-domain operation means a bounded local structure, declared observations/unknowns, parameterized proof obligations, instance verification, evidence updates and incremental recomputation. It does not mean exhaustive enumeration or proof of the entire world.

### 14.2 Two distinct operation paths — do not conflate

- The existing production-governance path is `services/lcse/kernel.ts` + `domain/lcse/adapterRegistry.ts` + `domain/lcse/professionHireAdapter.ts`. The known production vertical slice is `profession.hire`: it constructs GoalContract/EventTask/TransitionSpecification, canonical snapshot, RuleProtocol, EvidenceGraph and SIR; performs independent checks and a one-shot local Permit; delegates the actual write to the existing `hireCharacterToFaction` service/authoritative transaction; then requires committed readback.
- The current `domain/lcse/evidenceGraph.ts` uses four-valued verdicts `TRUE/FALSE/UNKNOWN/CONFLICT`; only `AUTHORITATIVE` or `DETERMINISTIC_DERIVED` trusted evidence can close a predicate. Player input, NPC reports and AI hypotheses may remain context but cannot become authoritative facts. `UNKNOWN` is not `FALSE`, and `CONFLICT` is not auto-collapsed. The hire slice's independent checker and readback are bounded to that operation; do not infer a universal independent-checker runtime.
- `domain/eventTask.ts` is a generic pure persistent-workflow state machine with dependency/wake conditions, resource budgets, retries, idempotent transitions, suspension and evidence-backed terminal verification. `services/lcse/kernel.ts` persists/transitions the EventTask as part of the `profession.hire` production run; `professionHireAdapter.ts` constructs it from the GoalContract and TransitionSpecification. This is one production operation using a reusable lifecycle contract, not a universal executor for all world tasks.
- The local `domain/lcse/permitGate.ts` explicitly is not cryptographic identity, online account security or a substitute for the production LCSE Middleware Permit service. Its one-shot capability is an application-runtime guard.
- The newer `domain/lcse/domainOperationKernel.ts` is a separate shadow/readiness evaluator. It explicitly does not authorize, execute or mutate world state. `TRUSTED_DOMAIN_OPERATION_REGISTRY` currently contains one `profession.hire` descriptor with `admission: SHADOW_ONLY` and `productionWriteEnabled: false`. Do not describe this new kernel as the production writer, and do not mistake the older hire vertical slice for general productionization of the new kernel.
- No generic operation adapter set for every game domain is established. Extend only a specific bounded operation when the roadmap requires it; reuse existing authoritative services and never create a parallel world-state store or duplicate domain evaluator.

### 14.3 WorldTick and NPC execution boundary

- `domain/worldTickRuntime.ts` currently registers only `world.signal.publish` as a generic task executor. Unregistered tasks may remain `READY_PENDING_EXECUTOR`; READY is a proposal, not proof of execution, and unknown task types have no side effects.
- This WorldTick limitation is separate from the EventTask lifecycle above: EventTask can be persisted and advanced by its operation-specific adapter/kernel, while the general WorldTick executor registry still has only the one registered task type. Do not equate a generic EventTask schema/state machine with a universal world-task execution engine.
- Production NPC work, study, insight, practice, social and other behavior remains concretely orchestrated through `services/actionHandler.ts`, `services/abilityService.ts` and their existing domain services. Do not claim these flows already run through a universal WorldTick/LCSE executor.
- `domain/npcAgentRules.ts` currently bounds an agent profile to 32 goals and 200 memories. V545 adds transaction-bound source evidence to supported NPC memory writes; it does not provide the later six-category memory model, complete self-model/perception/attention, long-term goal conflict resolution, self-reflection or a full virtual-consciousness loop.
- NPC autonomy is real in the existing scheduled/domain paths, but it is not equivalent to a fully generalized self-directed world agent. Preserve observation boundaries, deterministic domain checks, authoritative commands, transactions, events and readback.

### 14.4 Current PRE-stage source map and historical-document caution

- The live PRE-01—PRE-12 code/test/status map is `docs/engineering/PRE_V20_72_PREPARATORY_CROSSWALK_LIVE_2026-12-26.md`; use its unit IDs and closure labels to avoid duplicate engineering.
- `V20.72.0-LCSE-ROADMAP-CROSSWALK.md` records one bounded job-opening discovery slice, not the whole V20.72.0 roadmap.
- `V20.72.0-BASELINE-AUDIT.md` and `V20.72.0-FINAL-ACCEPTANCE.md` describe an older source/package candidate and its limited validation boundary. Their statements about protected files, missing full-project typecheck or absent browser/IndexedDB acceptance are historical evidence only; they do not establish the current branch's pre-stage status.
- Current acceptance must be determined from the active branch's source, exact tests, current GitHub Actions runs and the live PRE crosswalk. A stale status document, package version or historical release note cannot close a unit.
- The pre-stage is not released until every required PRE unit is individually closed and the combined Full PRE/browser acceptance gates pass. No local proof or bounded adapter may be promoted to global completeness.


### 14.5 Core technical T0–T8 implementation boundary

The `VN_Simulator_LCSE_Core_Technical_Implementation_Detail_V1.0` describes a broader target than the current V20.72.0 pre-stage. Current source evidence should be read as follows:

| Core target | Current code status |
|---|---|
| T0 GoalContract / EventTask / TransitionSpecification / ContextEnvelope | Partial: the `profession.hire` vertical slice has GoalContract/EventTask/TransitionSpecification and a canonical snapshot; no universal cross-domain contract/context-envelope layer. |
| T1 QuickAssessment / fast-slow routing | Partial domain scheduling/LOD and action budgets exist; no universal complexity router or reusable QuickAssessment contract across NPC/domain operations. |
| T2 SIU / ContextGraph / evidence aggregation | Partial: EvidenceGraph and StructureSnapshot exist in the hire slice; no general multi-domain SIU/ContextGraph runtime. |
| T3 B_path / Pareto route selection | Domain-specific deterministic planners exist for selected jobs/organizations; no universal B_path/Pareto planner. |
| T4 bounded silent background cognition | Not a general production capability. WorldTick task lifecycle exists, but only `world.signal.publish` has a generic executor. |
| T5 Policy Lab / strategy evaluation | Not implemented as a general runtime. |
| T6 SCDS research-data pipeline | Not implemented. StoryArchive/SaveBundle are gameplay history and persistence, not SCDS research data. |
| T7 LCSE structural computation and execution | Partial: L0, structural modes, evidence/SIR/Permit/readback and the hire vertical slice exist; the newer DomainOperationKernel remains shadow-only. |
| T8 NPC cognitive closed loop | Partial: NPC goals/memories, scheduling, work/study/insight/practice/social paths and long cruise exist; this is not a universal autonomous virtual-consciousness runtime. |

Do not promote a local implementation into a general T0–T8 capability. The V20.72.0 pre-stage PRE-01—PRE-12 closes its specified technique, employment, organization, resource, cruise and archive prerequisites; it does not silently absorb the entire T0–T8 program. Future implementation should be staged, typed, evidence-backed and attached to a concrete game-domain operation.

### 14.6 Architecture-source priority and superseded assumptions

- `VN_Simulator_LCSE_Virtual_World_Architecture_V2.0` describes a 12-layer logical architecture. The optimization-order document's 8/9-layer view is a different engineering granularity; do not collapse or treat them as competing layer counts.
- The V20.80 unified computation architecture's L0–L7 responsibilities are a third view focused on computational responsibility and authority flow. They are not a replacement for the 12-layer world architecture or the 8/9-layer engineering sequence; map interfaces between them instead of merging their counts.
- V2.0 contains a statement that the system is not an adult-game system and does not design adult-content modules. That statement conflicts with the user's separately designated highest-priority `双模式完整规则.docx`. Preserve the existing dual-mode architecture and its hard rules; do not use the V2.0 statement to delete, weaken or split those systems.
- V2.0's older Windows/UE5 client timeline is superseded by the user's latest direction: Godot is the intermediate client and UE5 the final client. The simulation/domain core must remain engine-independent; Godot/UE5 are presentation clients, not duplicate world simulators.
- These priority decisions are constraints on future work, not permission to change the highest-priority dual-mode rules or existing mature gameplay mechanisms.
- The `拓扑光子结构化计算芯片技术体系` is a physical execution-substrate research direction (including its 3.7 structured-computation mechanism and Chapter 5 compiler architecture), not the ontology, not the reduction method and not the current VN Simulator runtime. The current game is a TypeScript/React/Vite/Zustand software application; no photonic-chip execution is integrated. Hardware mappings, fabrication, error correction, latency, energy and performance advantages require independent physical experiments and must not be claimed as achieved by the game code.


### 14.7 EAG-PS, typed atomic DSL and bounded-synthesis boundary

- **EAG-PS** is evidence-anchored candidate generation: candidate production must be anchored to an explicit target, local domain, source/evidence set, admissible candidate language and validation contract. It is not unconstrained LLM generation and does not authorize world writes. Current game AI suggestions (for example, technique-library proposals) plus domain validators are bounded applications, not a generalized EAG-PS runtime.
- **Typed atomic DSL / SIR:** the current SIR is a typed intermediate representation for a bounded operation path. It is not yet a universal game-domain DSL or a replacement for each domain's authoritative rules.
- **Evidence graph / four-valued semantics:** the hire slice uses explicit trusted evidence and TRUE/FALSE/UNKNOWN/CONFLICT. This discipline must be preserved when expanding, but it is not yet proven to cover every game domain or every narrative source.
- **Bounded synthesis:** candidate and proof work must remain bounded by explicit target/domain/language/evidence/search budgets, with independent checking and counterexample/evidence updates. A finite candidate minimum or a locally closed proof cannot be promoted to a global open-world minimum/completeness claim.
- Any future EAG-PS or synthesis integration must reuse the same authoritative domain services and GameCommand/transaction/readback path. It must not create a parallel solver that writes game facts, nor weaken the existing dual-mode/content constraints.
