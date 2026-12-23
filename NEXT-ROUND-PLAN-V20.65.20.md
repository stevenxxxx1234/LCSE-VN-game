# 下一轮计划：V20.65.20 — ThinkGraph / Nmind 运算组织与分支合并契约

## 唯一基线

只使用本轮交付的 `VN-Simulator-V20.65.10-Open-Domain-Structural-Computation-Candidate.zip`。先核验 ZIP/CRC/哈希、复读 V20.65.10 验收与差异、复跑 108 项测试；不回退 V20.65.0，不重做本轮 scope/reduction contract，不进入 V20.66 数值与成长内核。

## 目标

完成通用结构计算架构的第二轮：把单次结构运算扩展成可组合的 ThinkGraph/Nmind DAG，明确串行、并行、分支、迭代、跨结构关系推演、结果合并和反证校验语义；让多领域复合任务能够共享计算组织层，但每个节点仍由领域 evaluator 负责语义。

## 先审计再实现

1. 复核 `structuralComputation.ts`、GoalContract/EventTask/TransitionSpec、SIR DAG 和现有 GameCommand 依赖关系。
2. 审核 V0.12 pp.427-509 的 Nmind/ThinkGraph、统一元逻辑贯穿规则、结果对应；pp.510-590 开放域与局域结构；第一部分 pp.659-739 多结构同步、分支及边界流程。
3. 核查现有 SIR DAG 是否足以承载计算依赖；不把执行 DAG、认知/计算 DAG、EventTask 业务生命周期混成一个图。
4. 明确节点输入输出类型、身份政策、作用域/证据版本、算子语义、资源预算、终止/迭代条件和 trace。

## 预计实现

- `NmindNodeContract`：输入结构 refs、输出结构 refs、领域 evaluator、meta-logic scope、domain rule ref、identity/relation/constraint context、proof obligations、result status。
- `ThinkGraphContract`：有向依赖图、串行/并行/分支/迭代/merge 节点、条件边、最大迭代/预算、取消与失败传播策略。
- 静态图校验：类型兼容、身份策略兼容、依赖循环/允许迭代边界、作用域一致性、证据引用、结果合并冲突。
- 四值分支合并：UNKNOWN/CONFLICT 保留；只有声明的合并算子可收敛；不得默认多数投票覆盖冲突。
- Differential/Property tests：拓扑顺序确定性、并行安全声明、循环预算终止、分支结果合并、跨结构关系端点和局域范围传播。
- 首先以只读/纯计算 harness 接入；没有独立 checker 和回放证据前，不扩大真实写入入口。

## 不做

- 不改现有双模式、UI、关系、战斗、物品、职业、世界调度或存档语义。
- 不新增生产领域适配器，不批量改造市场/生产/地图/NPC。
- 不把 AI/LLM 当作确定性 evaluator。
- 不声称已经实现完整开放域自动本体发现、通用 DSL 解释器或形式化完备证明。
- 不进入 V20.66.0 数值、属性与成长规则内核。

## 验收

- DAG 类型、依赖和作用域验证通过；显式循环边界与预算保证终止。
- 结果合并对 TRUE/FALSE/UNKNOWN/CONFLICT 有明确且可测试的规则。
- 不同计算节点不会因同有 input/output 就被假设可交换或可并行。
- 同一图和版本生成稳定 trace；输入版本变化触发正确的 scoped/full invalidation。
- 现有 108 项回归与新增测试全通过；保护机制哈希不变。

完成 V20.65.20 后，再评估是否需要 V20.65.30 做 Rule DSL / proof bundle / independent checker 与 Shadow-Replay 接口完善；之后才进入 V20.66。
