# VN Simulator V20.4.0 — 架构实施状态

## 1. 本版架构定位

V20.4.0 以 V20.3.0 为基线，重点推进稳定主角身份、世界与 Journal 命令入口、已迁移命令的持久领域事件日志，以及完整存档导入/导出和旧版迁移。

本版仍采用模块化单体和现有 Zustand Store；没有完成全局 Canonical Game State 抽离，不应视为完整 Game Domain Kernel。

## 2. 与两份方案的对应状态

| 设计要求 | V20.4.0 状态 | 未完成范围 |
|---|---|---|
| 唯一权威游戏状态 | 部分推进 | 仍由多个 Store 保存；并非全局单一状态容器 |
| 统一 GameCommand | 部分推进 | Character、Inventory、装备、时间、World 和 Journal 已有命令入口；关系、经济、资产及其他路径待迁移 |
| DomainEvent / Journal | 第一阶段 | 当前记录已接入命令；不是完整全域事件溯源、WORM 或全 Store 原子事务 |
| 事务与回退 | 保留并扩展 | 既有回合快照包含多个 Store；跨所有持久化写入仍不是物理 ACID 事务 |
| 稳定 CharacterId | 部分完成 | ECS 主键与主角指针使用 stable ID；历史文本、关系兼容字段和部分 UI 仍有名称映射 |
| AI ActionProposal | 受限 | 仅 V20.3 的窄 profile 文本适配；未覆盖原生 Provider schema 与全领域命令 |
| LCSE 控制平面 | 部分/未完成 | 保留已有 RuleProtocol 思路；完整任务处理器、LCSE 服务编排与执行后证明尚未接入 |
| 装备/属性/战斗 | 基础阶段 | V20.3 的装备事务和普通攻击计算保留；完整技能、功法、能量成本、战斗 UI/效果/奖励仍未完成 |
| World Scheduler / NPC | 基础阶段 | V20.3 只投影当前周日程与 LOD；尚无跨时段补算和完整自主行动 |
| 完整存档包 | 本版完成合同与迁移第一阶段 | 未覆盖 AI/API 配置和媒体二进制；需真实浏览器、多设备恢复验收 |

## 3. 命令与事件路径

```text
UI / 既有业务入口
      ↓
既有 Store action / command adapter
      ↓
GameCommand schema + world/entity version precondition
      ↓
GameCommandExecutor (current process)
      ↓
Store mutation
      ↓
DomainEvent commit observer
      ↓
IndexedDB DomainEvent Journal
      ↓
Turn transaction: pending → committed / rolled_back
```

命令执行仍在现有 Store 与业务服务中逐步接入。并非所有状态变化都会经过此路径；事件日志只代表已迁移命令。Journal 写入失败会记录持久化错误，并在显式 flush 时拒绝声称成功，但命令执行观察器不能使全部 Store 变成单一 ACID 事务。

## 4. 角色 ID 兼容策略

- 运行时 ECS 使用 `characterId`。
- `protagonistId` 运行时/持久化使用 stable ID。
- 旧名称指针在 hydration 与快照检查时转换/兼容。
- ECS 旧名称序列化与名称查找索引保留，防止破坏旧存档和现有 UI。
- 关系模型仍按现有逻辑使用，不因 CharacterId 迁移而创建第二套关系数据。

## 5. 存档包合同

存档 v2 当前键列表：
- `visualNovelSetupSettings_v3`
- `visualNovelGameState_v9`
- `visualNovelCharacterState_v10`
- `visualNovelInventoryState_v1`
- `visualNovelWorldState_v2`
- `visualNovelRelationEdges_v18`
- `visualNovelJournalState_v1`
- `visualNovelEroticStatus_v9`
- `visualNovelTurnHistory_v1`
- `visualNovelDomainEventJournal_v1`

迁移的旧键：`visualNovelGameState_v8`、`visualNovelCharacterState_v8`、`visualNovelSetupSettings_v2`、`visualNovelSetupSettings_v1`。旧 settings 主存储（可能包含 AI/API 凭据）不进入导出文件。

导入过程先验证整个文件，再生成导入前本地备份，然后在 IndexedDB readwrite transaction 中替换所有当前键并清理旧别名。未包含的当前键会被清空，避免残留状态污染恢复后的世界。导入与恢复前检查没有活动回合事务，恢复完成要求重新加载页面。

校验和为 FNV-1a，仅检测意外损坏，不具备密码学签名能力；文件最大 50 MB。AI/API 配置 Store（可能包含凭据）和媒体库文件不随存档移动；导入后仍需在本机配置 AI Provider。

## 6. 双模式、关系和成人规则保护

剧情故事模式与情爱交互模式继续使用同一人物实体与共享游戏状态。没有新增 `normalRelations` / `eroticRelations`，没有复制人物或好感度数据。

与 V20.3.0 比较，14 个重点保护文件中的 13 个字节级不变。`stores/useRelationStore.ts` 是唯一内容有差异的保护文件，差异仅为将 Zustand persist adapter 指向 `idbStorage`，以便纳入统一存档；RelationEdge 类型、数据字段、同步/计算/映射方法未改动。`types.ts`、故事/情爱规则提示词、验证器、成人状态和面板文件均保持字节级一致。

## 7. 测试

- `npm test`：四组测试通过（turn snapshot / game action / V20.3 domain / V20.4 contracts）。
- 独立严格类型检查：`gameCommand`、`domainEvent`、`saveBundleContract`、version 模块通过。
- 92 个 `.ts/.tsx` 非声明源码文件语法转译：0 diagnostics。
- 完整项目 `typecheck`：阻塞，缺少 `vite/client`。
- Vite build：阻塞，缺少 Vite 依赖。
- Windows/browser/AI E2E 与长时模拟：未验证。

## 8. 下一轮验收顺序

1. 先完成依赖、typecheck、build、Windows/browser 启动验收。
2. 继续逐个迁移经济、资产和其他 Store 写入，补全跨领域事务一致性。
3. 建立全域持久事件、重放与备份恢复一致性。
4. 实现原生 ActionProposal、LCSE 校验及白名单 GameCommand 映射。
5. 形成技能/功法学习与战斗闭环，再开放完整玩家 UI。
6. 扩展 NPC 时间事件队列、历史补算和自主社会/经济/势力行动。
