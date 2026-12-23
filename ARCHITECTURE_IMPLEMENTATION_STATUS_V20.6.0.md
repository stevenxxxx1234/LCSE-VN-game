# VN Simulator V20.6.0 — 架构实施状态

## 1. 版本定位

以 V20.5.0 源码包为唯一代码基线。本轮聚焦 A5/A6 中 NPC 周日程投影和 LOD 调度边界，未扩大为完整 NPC 自主 Agent 或动态社会模拟。

## 2. 架构映射

| 架构层/里程碑 | V20.6.0 实际状态 |
|---|---|
| Game Application / Command Router | 沿用既有时间推进路径；NPC 更新经 Character Store 既有 GameCommand 入口 |
| Game Domain Kernel | 周日程解析、活动状态投影和输入校验在确定性领域代码执行，不调用 AI |
| World Scheduler / Simulation LOD | 新增周边界、跨午夜、重叠优先级和空活动清除；沿用 1/6/24/168 小时 LOD |
| AI Semantic Engine | 本轮不新增语义候选或 NPC 规划器 |
| LCSE Middleware | 本轮不声称已完成 LCSE 生产接入；无 LCSE 时确定性日程仍能运行 |
| Persistence | 沿用 V20.5 角色 Store 和 GameCommand 持久化；没有新增持久化字段或 schema 迁移 |

## 3. NPC 周日程执行闭环

```text
GameClock advance
      ↓
collect current characters + active/focus selectors
      ↓
validate safe world-hour + unique stable Character IDs
      ↓
apply per-NPC Simulation LOD interval
      ↓
read bounded weekly schedule blocks (max 64 / profession)
      ↓
resolve same-day / overnight / week-boundary block
      ↓
choose deterministic priority winner
      ↓
write currentActivity + optional location + lastWorldSimulationAt
      ↓
clear stale currentActivity when no block is active
```

该闭环只投影调度检查时的当前活动，不会对时间跳跃区间逐小时生成工资、移动、社交或任务等历史行为。远景 LOD 的活动更新有意延迟到下一次调度触发。

## 4. 当前明确未完成项

- NPC 人物认知、客观事实/主观信念分离、长期记忆、目标生成与自主行动计划；
- 跨时间段完整补算所有 NPC 行动、副作用和事件生命周期；
- 职业市场、招聘、工资、商业市场和势力自主行动；
- 完整技能研修、功法学习/激活以及完整回合战斗；
- AI ActionProposal 全业务覆盖、生产级 LCSE 连接和审计验证；
- 全 Store 单一物理事务持久化、长期回放/压力测试；
- 完整项目依赖、构建、Windows/浏览器运行认证。

## 5. 回归/保护

- 六组 npm 测试通过；NPC scheduler 独立严格编译通过；93 个 TS/TSX 文件语法扫描 0 诊断。
- 13 个双模式/关系/成人域保护文件相对 V20.5.0 字节级一致。
- 无关系数据拆分；无关系规则或成人领域底层规则变更。
- `SCHEMA_VERSION` 保持 21；本轮无存档字段新增。

## 6. 运行验收限制

当前构建环境的 npm registry DNS 返回 `EAI_AGAIN`；完整 typecheck 缺少 `vite/client`，Vite build 缺少 `vite` 可执行文件。Windows 实机、浏览器 UI、AI Provider E2E 和长时间运行压力测试未验证。交付是源码安装 ZIP，不是编译 EXE 或离线安装包。
