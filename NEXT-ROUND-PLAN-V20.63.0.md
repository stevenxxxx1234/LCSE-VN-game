# 下一轮优化计划：V20.63.0 — WorldEvent / EventTask 事态生命周期

## 唯一代码基线

`VN-Simulator-V20.62.0-GoalContract-Four-Element-Candidate.zip`。先验证 SHA-256、ZIP CRC、重复路径、完整解压和所有文件哈希；再复核本版审计文件，并在改动前重跑全部 103 项 `test:*`。

## 路线位置

V20.63.0 是 V20.62 GoalContract 后的下一阶段。目标是将一次性行动组织成持续事态，而不是提前进入 V20.64 TransitionSpec 或 V20.65 SIR/LCSE Gateway。

Roadmap 要求的 EventTask 候选字段包括：eventId、goalId、parentEventId、relatedEventIds、subjectStructureIds、targetStructureIds、eventType、currentState、currentStep、dependencyGraph、createdAt、updatedAt、nextWakeupWorldTime、wakeConditions、priority、resourceBudget、maxStepsPerTick、retryAfter、deadline、resultContractRef、evidenceRefs。

Roadmap 状态至少包含 DRAFT、VALIDATING、READY、RUNNING、WAITING、BLOCKED、REPLANNING、COMPLETING、COMPLETED、FAILED、CANCELLED、EXPIRED、SUSPENDED。事态必须可等待、暂停、取消、重规划、派生子事态、恢复、结案，并且状态变化可追溯。

## 开始编码前必须完成的只读代码审计

1. 读取 V20.62 GoalContract 的所有类型/验证/版本语义和 profession.hire 示例，确认 GoalContract 是 EventTask 的目标依据，但不是 EventTask 本体。
2. 完整追踪 `domain/v214ModelExtensions.ts` 中 `NpcGoalRecord`、NPC Agent 目标/意图、`worldScheduler`、WorldClock/回合推进、`actionHandler` 和现有计划/调度行为。
3. 追踪 `DomainEvent`、Event Journal、TurnTransaction、持久化恢复、幂等和现有任务/Journal 记录，厘清事实事件与持续事态的区别。
4. 核对所有现实候选入口（例如 NPC work/study/search_job/wait、玩家长期目标、profession hire），形成字段权威/生命周期归属表。明确哪一个是目标描述、哪一个是当前意图、哪一个是实际执行命令、哪一个是持久事实。
5. 先列状态转移表和合法/非法迁移矩阵，再设计最小 EventTask 模型；不因路线图字段列表而盲目一次性把所有字段加入存档。

## 建议实施切片

- 首先新增纯领域 EventTask 类型、状态转移守卫、依赖/父子/关联关系校验、预算/截止/唤醒条件规范，以及领域事件记录契约。
- 实现确定性状态转换函数：WAITING、BLOCKED、SUSPENDED、REPLANNING 等非终态必须定义清晰的唤醒/恢复入口；CANCELLED/COMPLETED/FAILED/EXPIRED 等终态禁止重新激活，若继续目标则建立新事态或显式后继关系。
- `goalId` 引用既有 GoalContract 身份，不把 eventId 混进 V20.62 GoalContract，也不使用 display name 代替稳定结构 ID。
- 初期可保持与现有 NPC Goal/Journal/Action Intent 的只读交叉表，不直接替换它们，也不自动把既有目标提升成持续事态。
- 后续若需要运行时接入，必须先证明 Scheduler 的调用时机、WorldTime 来源、持久化/恢复和幂等边界；不能仅为了演示而写入现有 Stores。

## 强制测试

- 状态转换合法性/非法转移；终态不可复活；取消后无后续命令；等待唤醒只触发一次。
- deadline、retryAfter、maxStepsPerTick、resourceBudget 的上限/优先级/抢占不突破父预算。
- 父子目标依赖、关联事态组无环、引用有效；子事态完成不能错误地单独宣称父目标完成。
- 同一输入/快照/策略版本结果可重放；重复 tick / 重复唤醒不会重复副作用。
- EventTask 完成与 GoalContract 的 ResultContract 区分；事态完成不等于 Narrative 输出成功。
- WAITING/BLOCKED/SUSPENDED 恢复时重新验证受影响条件，不能沿用过期快照。

## 保护范围

不得改变双模式、剧情分发、Character 生命周期、关系规则、职业/薪资规则、Combat、Inventory、AI Provider、存档迁移或现有 NPC 生活算法。不要把 Journal Goal、NpcGoalRecord、currentIntent 直接改名当作 EventTask。不要做大规模 Store/ActionHandler 重构。无真实存档样本与迁移回滚计划，不增加生产存档字段。

## 明确不做

- 不提前实施 V20.64 TransitionSpec 的确定性领域变换注册表。
- 不提前实施 V20.65 SIR、Permit、独立 Checker 或 V5 生产接入。
- 不猜测 Middleware `OPAQUE_UNMAPPED` 字段语义。
- 不引入关系图的重复重构。
- 不运行 Vite，不将 Vite 状态作为其他工作阻塞项。

## 交付门槛

先完成只读审计和状态机设计；再做最小纯领域实现；新增测试并全量运行 `test:*`；检查 35 项保护面和本轮新增保护文件；打包后独立解压再次运行全量测试；如运行时/浏览器条件缺失，明确标记 NOT_ESTABLISHED，不宣称生产端到端通过。
