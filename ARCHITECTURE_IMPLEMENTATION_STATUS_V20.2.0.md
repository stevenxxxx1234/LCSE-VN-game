# VN Simulator V20.2.0 — 架构实施状态

## 本版架构定位

本版是 A0（接口与职责边界）中的一个有限落地步骤：先将双模式玩家行动入口标准化为应用层请求合同，再将请求路由到现有业务路径。尚未完成 Game Domain Kernel 的整体抽离，也未实施完整 Event Journal / World Scheduler。

## 当前逻辑

```text
玩家入口（剧情 / 情爱 / 剧情巡航）
              ↓
        GameActionRequest
              ↓
    schema + mode/source 校验
              ↓
    冻结本次入口目标选择
              ↓
     原有模式处理函数
              ↓
既有 RuleProtocol / 模式规则 / AI Provider
              ↓
  既有程序校验与世界状态更新
              ↓
  既有回合事务与回退记录
```

`GameActionRequest` 是应用层输入合同，不是 Canonical Game State，不是关系模型，不是新的成人模块，也不取代 LCSE RuleProtocol。

## 双模式保持规则

- 剧情与情爱是两个不同的交互入口和既有内容流程。
- 两个入口共享同一个角色实体、世界、属性、数值、时间、背包、资产、关系及存档系统。
- `storyInteractionTargets` 和 `interactionTargets` 只是 V20.1.0 已存在的 UI 目标选择状态，本版只在行动开始时读取相应列表并冻结到请求；它们不是人物关系或好感度记录。
- 关系类型、好感度数据结构、关系同步、好感度计算、情爱关系流程、模式提示词、规则文本、验证器及情爱状态卡协议均没有被本版改写。
- 一个行动的模式由请求来源及 mode 一起决定；交叉来源会被请求校验拒绝。
- 同一个 NPC 可以在不同模式入口分别被选中；最终仍引用同一个现有人物数据对象。

## 与两份总方案的对应

| 总方案要求 | V20.2.0 状态 | 说明 |
|---|---|---|
| 唯一权威游戏状态 | 未完成 | 本版未抽离各 Store 的权威写入路径 |
| 统一 GameCommand | 部分 | 新增统一输入请求合同，尚未覆盖所有系统命令 |
| AI 输出候选而非直接写状态 | 部分 | 仍需逐步改造现有 Provider 返回结构与 Patch 路径 |
| LCSE 结构/协议控制 | 部分 | 保留既有 RuleProtocol；请求来源元数据进入审计 |
| 双模式流程边界 | 本版完成范围 | 玩家输入、快捷入口、面板、地图和巡航走统一请求合同；底层规则未改 |
| 共用人物关系 | 保持现状 | 未新建任何分离关系数据；旧关系实现原样保留 |
| Event Journal + Snapshot | 部分 | V20.1.0 回合快照保留；本版扩展快照/行动合同测试 |
| World Scheduler / NPC LOD | 未实施 | 后续阶段 |
| 稳定 Character ID | 未实施 | 当前仍使用名称作为 UI 目标选择的兼容引用 |
| Game Domain Kernel 抽离 | 未实施 | 仍有大量规则位于旧服务和 Store |
| Unreal 3D 客户端 | 未实施 | 当前仍为 Vite/React 原型 |

## 文件保护清单

本版构建前对下列 V20.1.0 文件进行 SHA-256 对照，均未改变：

`types.ts`、`services/relationshipSync.ts`、`services/interactionEngine.ts`、`stores/useRelationStore.ts`、`services/dualModeValidator.ts`、`services/eroticStatusProtocol.ts`、`content/rules/eroticInteractionRules.ts`、`content/rules/storyInteractionRules.ts`、`prompts/eroticInteractionRules.ts`、`prompts/storyInteractionRules.ts`、`components/EroticPactPanel.tsx`、`components/EroticStatusModal.tsx`、`stores/useEroticStatusStore.ts`、`components/EroticInteractionPanel.tsx`。

## 验收限制

专项契约测试、83 个 TS/TSX 文件语法转译、请求契约独立严格类型检查通过。完整项目类型检查与生产构建因环境依赖缺失未执行成功；Windows 实机和 AI 服务端到端验证未完成。不能宣称本版已达到“所有功能运行、无 Bug”的完整发行验收。

## 下一版本建议顺序

1. 补齐依赖环境并完成完整 `typecheck` / `build` / Windows 运行回归。
2. 建立稳定 Character ID 的兼容迁移方案（仅应用层先做映射，不擅改关系规则）。
3. 梳理并统一权威状态写入口，形成真实 `GameCommand` 执行层。
4. 将 AI 返回规范化为 ActionProposal，逐系统迁移装备、物品、关系、经济等领域命令。
5. 建立正式领域事件及事务快照/回放一致性。
6. 在稳定内核上继续战斗、技能、功法、职业、经济与世界模拟系统。
