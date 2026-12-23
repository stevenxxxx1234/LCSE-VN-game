# VN Simulator V20.7.0 — 架构实施状态

## 1. 本版定位

V20.7.0 以 V20.6.0 源码包为唯一代码基线。本轮依据架构方案第 3、7、8、17 章及 ADR-10/11，并对照内容优化表 P5/P6/P7，完成 NPC 周排班在多个 LOD 时间检查点之间的有界补算与审计摘要。

## 2. 架构里程碑状态

| 架构阶段 | 当前状态 | 事实边界 |
|---|---|---|
| A0 架构接口冻结 | 部分完成 | 已有 GameCommand、DomainEvent、ActionProposal、World Scheduler 等契约；RuleProtocol/LCSE 完整接入仍未完成 |
| A1 Game Domain Kernel | 部分完成 | 若干纯领域规则可独立测试；Zustand/ECS 仍保存主要运行状态，尚未完整剥离 UI/Store |
| A2 确定性数值引擎 | 部分完成 | 有基础装备校验、攻击结算和经济结算；完整属性/EP/技能/功法/战斗/资产经济仍未完成 |
| A3 LCSE 游戏适配层 | 未完成 | 有 RuleProtocol 与候选校验基础；未接入真实独立 LCSE 服务及全流程权限/执行后验证 |
| A4 AI Semantic Engine | 部分完成 | 有多 Provider、ActionProposal 局部适配；AI 候选覆盖和统一重试/任务/审计链未完成 |
| A5 动态 NPC 与记忆系统 | 部分完成 | 已有 LOD、周排班、跨时段检查点补算；认知、长期记忆、目标规划、真正自主行动尚未完成 |
| A6 动态世界模拟 | 部分完成 | 已有时钟推进、NPC 排班与部分世界事件；职业市场、商业市场、势力活动、关系演化和完整事件队列未完成 |
| A7 事务、持久化与稳定性 | 部分完成 | 有共享回合快照、DomainEventJournal、存档包校验、经济事务；跨 Store 真正 ACID 与长时间压力验收未完成 |
| A8 Unreal 客户端 | 未开始 | 当前仍是 React/Vite 浏览器端；没有 Unreal 3D 客户端 |

## 3. V20.7.0 新增实现

| 功能 | 状态 | 实现边界 |
|---|---|---|
| LOD 检查点补算 | 完成本轮范围 | 根据 NPC 上次模拟时刻及其 LOD 间隔生成有界检查点 |
| 排班转变识别 | 完成本轮范围 | 只记录活动/已指定地点发生变化的检查点 |
| 最终状态提交 | 完成本轮范围 | 当前时刻最终活动/地点/模拟时刻只写入一次角色实体 |
| 过长区间保护 | 完成本轮范围 | 每 NPC 最多 168 个检查点；旧检查点合并数量显式记录 |
| GameCommand 审计摘要 | 完成本轮范围 | `world.npc-schedule` 命令保存有界补算参数和最多 12 个转变样本 |
| 存档兼容 | 无破坏性变更 | 没有新增持久化字段，Schema 21 不变 |

## 4. 内容系统阶段状态

| 内容模块 | 当前总体状态 | 仍需完成 |
|---|---|---|
| NPC 日程 | 部分实现 | 事件边界精确化、NPC 长期目标/记忆、跨日自主行为 |
| NPC 自主社会行为 | 未完成 | 社交、移动、求职、交易、加入/离开势力等真实状态转移 |
| P5 职业/工资 | 部分实现 | 招聘、面试、入职、晋升、排班与工资账本闭环 |
| P5 资产经济 | 部分实现 | 商店/购买、交易流水、股票/房产/企业资产及市场供需 |
| P4 战斗 | 部分实现 | 完整回合制、技能/功法、状态效果、防御闪避、奖励和战斗日志 |
| 技能/功法 | 未完成 | 学习条件、消耗、掌握状态、使用和传授闭环 |
| P7 稳定化 | 部分实现 | 长时间、多 NPC、多档案、异常恢复及性能压力验收 |

## 5. 时间补算边界

- LOD 间隔继续为 1 / 6 / 24 / 168 小时。
- 每 NPC 每次最多 168 个排班检查点，未检查的旧检查点通过 `coalescedCheckpointCount` 记录。
- 精确当前时刻始终纳入最终采样。
- 审计转变样本最多 12 条；超过时保留首尾样本并记录省略数。
- 只写入当前最终状态，不伪造历史工资、交易、旅行、社交或其他自主行为。

## 6. 双模式/关系规则保护

与 V20.6.0 比对的 13 个文件字节级一致：
- `services/relationshipSync.ts`
- `services/interactionEngine.ts`
- `stores/useRelationStore.ts`
- `services/dualModeValidator.ts`
- `services/eroticStatusProtocol.ts`
- `content/rules/eroticInteractionRules.ts`
- `content/rules/storyInteractionRules.ts`
- `prompts/eroticInteractionRules.ts`
- `prompts/storyInteractionRules.ts`
- `components/EroticPactPanel.tsx`
- `components/EroticStatusModal.tsx`
- `stores/useEroticStatusStore.ts`
- `components/EroticInteractionPanel.tsx`

没有创建两套关系数据，没有更改人物好感度/关系规则、剧情模式规则或情爱模式规则。

## 7. 测试与运行认证

通过：六组 `npm test`、三个领域模块独立严格检查、93 个 TS/TSX 文件语法转译无诊断、13 个保护文件 SHA-256 一致、ZIP 完整性与干净解压测试。

未完成：在线依赖安装（当前环境安装超时）、完整项目类型检查（缺少 `vite/client`）、Vite 生产构建（无 Vite 可执行文件）、Windows/浏览器/AI Provider 端到端与长时间世界压力测试。

该版本不得标记为完整运行认证完成。

## 8. 下一阶段

1. 解除依赖安装阻塞，完成完整 TypeScript、Vite 构建、Windows 和浏览器 E2E。
2. 将排班转变升级为有生命周期的 NPC 世界事件，并加入可回放的目标/行动结果。
3. 在程序规则下实现招聘、工资结算、NPC 移动、社交、交易与势力行动。
4. 完成技能/功法与完整战斗闭环，继续保持 AI 只提交候选、Game Kernel 决定最终结果。
