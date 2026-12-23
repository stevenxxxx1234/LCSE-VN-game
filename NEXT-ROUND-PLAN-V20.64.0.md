# 下一轮计划：V20.64.0 — Transition Specification 结构变换契约

## 唯一源码基线

`VN-Simulator-V20.63.0-EventTask-Lifecycle-Candidate.zip`。下一轮开始时重新核对 ZIP SHA-256、CRC、完整解压和重复路径；阅读 V20.63.0 最终验收、EventTask 设计、代码边界审计、跨阶段对齐文档，并在任何改动前重跑全部 `test:*`。

## 路线位置

V20.64 位于 V20.62 GoalContract 与 V20.63 EventTask 之后，目标是把 `S_path` 中的领域步骤提升为可验证的结构变换契约。不得提前实现 V20.65 的生产 SIR Gateway，也不得将 TransitionSpec 直接接入所有游戏操作。

## 本轮精确目标

以现有 `profession.hire` 作为唯一代表性案例，建立纯领域 `TransitionSpecification`：

1. 明确操作涉及的结构身份（Character、Faction/Organization、JobOpening、Profession 及相关关系）。
2. 分别声明 P_id（对象身份与版本保持）、P_exec（权限、环境、名额/薪资/资格等执行准入）、P_task（本次招聘目标及成功条件）。
3. 将 EventTask 计划步骤映射到具体的 GameCommand/领域操作标识，不允许只有自然语言步骤。
4. 明确前置快照、依赖对象版本、资源预算、授权要求、幂等键、冲突检测和执行排序。
5. 定义可观测后置条件与逐对象 Readback 需求，区分事务提交成功、领域结果成功和叙事输出成功。
6. 定义失败类别、是否可重试、补偿/回滚边界和不能补偿时的 reconciliation 要求。
7. 对每条映射标注已有生产证据、缺失证据与适配器责任，不以样例数据代替真实领域验证。

## 开始编码前的代码推演

完整追踪并记录 `FactionScreen` → `hireCharacterToFaction` → `executeAuthoritativeMutation('profession.hire')` → 事务 precheck/recheck → Organization member/Enrollment/JobOpening 写入与回读 → Profession 更新。逐项确认现有服务的身份源、岗位名额、工资承诺、权限、事务快照、DomainEvent 和幂等行为。特别调查当前尚未证实的独立 Profession 最终回读，以及是否存在专用 Permit，不得假设它们已经实现。

## 实施边界

- 先新增纯领域 TransitionSpec 类型、验证器、`profession.hire` 只读映射和测试。
- 不改 FactionScreen、招聘服务、actionHandler、GameCommand 注册表、工资算法、组织成员规则或 UI 流程。
- 不改变双模式、人物/关系、战斗、背包、世界时间、NPC 日常行为或现有存档。
- 不将 TransitionSpec 写入真实执行器，不提前引入 Permit 或模拟 SIR 结果。
- 若某项后置条件没有独立权威回读，必须保持 NOT_ESTABLISHED，并在 V20.65 规划可信 Adapter 的补齐方式。

## 强制测试

覆盖 P_id/P_exec/P_task 分离、目标绑定与版本、对象版本冲突、资源/权限约束、命令映射唯一性、步骤 DAG、幂等键、前置/后置证据要求、补偿策略完整性、缺失回读拒绝、未知/冲突状态 fail-closed、profession.hire 只读映射隔离。

跑完全部 `test:*`，核对 35 个保护文件、全量源码差异，独立解压最终 ZIP 并再次跑全量测试。Vite 继续跳过。

## 后续 V20.65 前置条件

TransitionSpec 的领域语义、命令映射、证据需求和生产缺口审核通过后，才进入 SIR / LCSE Adapter。V5 DEV-0.17.0 仍仅作为候选架构参考；需先解决领域 Owner 签核、OPAQUE_UNMAPPED 映射、RLS 真实验证和 Replay/Shadow/Canary 证据边界。
