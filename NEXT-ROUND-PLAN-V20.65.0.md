# 下一轮计划：V20.65.0 — SIR / LCSE Game Adapter 与代表性真实闭环

## 唯一基线

使用 `VN-Simulator-V20.64.0-Transition-Specification-Candidate.zip`。开始前重新验证 ZIP SHA/CRC/成员、阅读 V20.64 最终验收/TransitionSpec/招聘调用链审计/跨阶段说明，再重新运行所有 `test:*` 基线测试。不得回到 V20.62 或 V20.63。

## 目标

按工程顺序表完成 V20.62 GoalContract → V20.63 EventTask → V20.64 TransitionSpecification → V20.65 Game LCSE Adapter 的第一条真实闭环。范围仍先限于一个代表性低/中风险领域操作 `profession.hire`，不是一次把 15 类 Transition 全部铺开。

## 必须接入的端到端链条

1. **目标入口**：保留现有 FactionScreen 招聘按钮及原有参数与交互流程；在应用编排层为既有请求创建/绑定 GoalContract、EventTask、TransitionSpec，不另造第二套招聘写入路径。
2. **权威主体与授权**：当前 UI 要求 `protagonist.characterId`，但 professionalService 没有独立的当前主角身份/权限断言。先由领域 Owner 明确“当前主角代表玩家申请岗位”的权限语义；在领域调用入口与 PermitGate 对 actor、action、faction、opening、contractId、world/entity version 绑定并 fail-closed。不得直接把 UI guard 当权威 Permit，也不得擅自放宽原有玩家流程。
3. **持久化 EventTask**：制定版本化事件任务存档契约，兼容旧存档缺省值；纳入 SaveBundle 导出/预检/导入、TurnSnapshot 捕获和恢复、事务回滚、重启恢复与重复唤醒测试。若完整持久化成本/证据不足，禁止将其标记为已接入生产。
4. **Canonical Structure Snapshot**：从权威 Character ECS/Store、Faction、JobOpening、技能、Protagonist/permission 与 worldVersion/entityVersion 构建快照。明确身份、版本、缺失字段/null 语义和来源；Faction/JobOpening 没有独立 entityVersion 时不得伪造，使用已验证的 worldVersion/交易串行化边界或先新增可靠版本控制。
5. **RuleProtocol / EvidenceGraph**：把 Goal/Transition 谓词映射到现有 `validateProfessionRoleSkill`、`validateFactionJobOpening`、工资承诺校验、生命状态、组织等级和岗位容量规则。每项证据有 source、version、scope、freshness、owner 和可复核引用；未知/冲突/过期均拒绝执行。
6. **SIR 与独立校验**：建立 GameLCSEAdapter、StructureSnapshotBuilder、RuleProtocolBuilder、EvidenceGraphBuilder、FormalValidator、IndependentChecker、SIRCompiler/Validator。SIR 必须绑定唯一 TransitionSpec 版本和目标快照，不能绕过游戏领域规则。
7. **PermitGate**：授权主体/动作/目标/范围/版本/有效期/幂等键全部绑定；Permit 不能由 AI 输出或调用方布尔值自我声明。V5 DEV-0.17.0 仍只是候选参考，不能使用假 Permit 或合成治理证据声称生产可用。
8. **执行复用现有领域服务**：保留 `hireCharacterToFaction` 作为唯一招聘写入路径；避免复制招聘资格、Payroll、成员、岗位占用逻辑。新增适配器调用必须避免同一合同二次执行，使用既有 commandId/contractId 幂等语义。
9. **事务/事件边界**：保留 TurnTransaction 的单一提交边界；预提交失败通过现有回滚处理；提交后回读发现不一致时，不得再假称旧快照能回滚，必须明确 OUTCOME_UNKNOWN、reconciliation、前向补偿或人工恢复的真实实现。
10. **提交后 Readback**：提交后独立重新读取 Character.professions、Faction.memberCharacterIds、Faction.enrollments、JobOpening.openingsRemaining；与 ResultContract 逐项比对。DomainEventJournal 只证明命令事实/关联，不可替代业务事实。
11. **ResultContract 与 EventTask 结案**：只有四项真实权威结果事实、目标成功谓词和必需证据均通过，才完成 EventTask；部分成功、失败、未知、冲突和补偿状态必须保留并可恢复。
12. **幂等与异常路径**：测试相同 contractId 重放不产生二次名额扣减；命令 ID 冲突拒绝；提交结果未知先回读再决定；重复唤醒/恢复不重复招聘；没有足够证据时禁止自动重试。

## 保留边界

- 不改变双模式、双模式规则、招聘 UI 交互目标和既有职业资格/工资/成员规则。
- 不批量迁移 NPC Goal、Journal Goal 或全部 WorldEvent；它们语义各异。
- 不把 V5 数据库 13 表/102 字段直接映射为游戏事实；无 Owner 批准的字段保持 OPAQUE_UNMAPPED。
- 不宣称 V5 为 Production GA；先本地 Adapter、Shadow/Replay 验证，再按风险准入。
- Vite 继续跳过。

## 验收门槛

- 真实调用链通过一个完整 `profession.hire` use-case 测试（成功、资格不符、岗位满额、资金不足、版本冲突、事务回滚、提交后不一致、未知结果、重复请求）。
- 存档保存/恢复和 TurnSnapshot 回滚不丢失/重复 EventTask。
- 四类业务 Readback 独立通过，Journal 不冒充结果证据。
- 证明无重复雇佣、无重复岗位名额扣减、无非预期工资扣款/预留。
- 旧测试全通过，受保护机制哈希无意外变化，最终 ZIP 独立解压复测。
- 真实生产执行准入必须由已实现的授权、独立校验、权威快照与 Readback 一起证明；否则保持 CANDIDATE_ONLY，不开启真实执行。
