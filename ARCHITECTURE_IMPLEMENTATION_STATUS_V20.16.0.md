# V20.16.0 架构实施状态

## 1. 核心架构审查结论

本轮依据两份核心方案与 V20.15.0 最新实现，继续保留 React/Zustand 模块化单体，不提前拆分微服务。GameCommand + DomainEventJournal + TurnSnapshot 作为现有 TypeScript 原型的权威写入协作骨架；AI/剧情仍不是游戏规则裁判。关系图继续作为故事模式与互动模式共享投影，不建立第二套关系模型。

## 2. P1 状态矩阵

| 领域 | V20.16.0 状态 | 真实写入路径 | 未覆盖边界 |
|---|---|---|---|
| 事务生命周期 | 已增强 | `executeAuthoritativeMutation` / `runTransactionLifecycle` | 仍依赖当前多 Store 快照，不是数据库 ACID |
| 世界时间 | 关键主路径已收口 | `advanceTimeAndWorld` → `world.advance` → `advanceTimeAndWorldCore` | 部分世界元数据初始化/重置不属于普通时间推进命令 |
| 世界/势力 | 主要 Store 公开写入已收口 | `useWorldStore` async setters → authoritative command | 仍需审计绕过 Store 的直接 `setState`/ECS 写入和第三方调用方未 await 的边界 |
| 关系 | 双向关系主路径已收口 | `authoritativeRelationshipService` → GameCommand → 双角色 + RelationEdge | 受保护交互引擎保留直写实现，依赖每个调用分支都正确执行外层投影；尚需更多运行态分支覆盖 |
| 角色档案 | 常见手动编辑已收口 | `updateCharacterAuthoritatively` | 仍有部分服务/初始化/AI 结果直接调用同步 Store command；需完整盘点 |
| 持久化 | 失败关闭增强 | IndexedDB 写入队列、flush barrier、tombstone、旧存档 fail-closed | IndexedDB 实机故障/配额/浏览器崩溃未测 |
| 重启恢复 | 事件日志损坏时 fail-closed | pending/restoring snapshot recovery + event journal reconciliation | 无真实浏览器进程被强杀与数据损坏注入测试 |

## 3. P1 迁移明细

### 已接入的范围
- WorldStore：世界事件添加/确认/删除、传闻、国家/势力/修行体系映射、reset。
- World clock：时间推进连同世界派生行为处于一个外层命令快照。
- RelationEdge：双向好感、关系标签、初遇关系、删除、角色关系投影与角色删除清理。
- CharacterScreen：主要资料、数值和属性编辑使用快照事务适配器。
- 角色生命周期的引用清理与 purge 使用聚合事务。
- `persistentStorage` 的 IndexedDB 读写与删除失败、旧镜像和 tombstone 行为增强。
- `domainEventJournal` 日志恢复校验，不把损坏数据当成空日志继续游戏。

### 仍未完全迁移的范围
- `useCharacterStore` 内仍有若干同步命令接口和历史直接调用方。它们有 GameCommand / 规范化校验，但并非每个独立调用都建立自己的快照事务。
- 角色生成、AI 补全、跟随状态、服务职业、课程学习、技能和战斗等部分业务已使用各自交易/父事务；仍须完成全仓静态调用图和 UI/E2E 路径核对。
- `useGameStore` 里的部分展示/初始化字段和事件监听器直接投影 `setState`；普通故事/角色变更已有外层快照，但并非每一项 UI 投影都建模为独立领域命令。
- 关系旧模块受到用户要求的保护，未直接改造；必须确保所有对其的调用在关系边同步前仍处在父事务中。
- 多个 Zustand Store 仍非单一原子数据库；当前是应用层快照、写入屏障、事件日志和恢复流程协调。

## 4. P3—P6 与 P2 状态

| 顺序 | 领域 | 当前状态 | V20.16.0 是否实现 |
|---|---|---|---|
| 2 | P3 遗迹/典籍/专业服务市场 | 现有组织课程、典籍基础和服务领域 API 保留 | 本轮未新增；遗迹与完整市场 UI 未完成 |
| 3 | P4 技能战斗 | 已有确定性基础回合战斗 | 本轮未新增；学习招式/资源/冷却/完整效果未接入 |
| 4 | P5 企业经济 | 有工资/账本/资产交易基础 API | 本轮未新增；企业生产/库存/销售/股票撮合未完成 |
| 5 | P6 NPC 自主行动 | 已有目标/记忆/意图结构 | 本轮未新增；实际工作/交易/生产/组织行动未完成 |
| 6 | P2 继承 | 有遗产快照/指定继承基础 | 自动继承人、争议、完整事件 UI 按用户指示延后 |

## 5. 运行与验证限制

- `npm test`: 18 组测试命令通过。
- TS 5.8.3 源文件语法转译：129 个非声明 TS/TSX 文件、0 诊断。
- 14 个受保护关系/双模式/成人规则文件 SHA 与 V20.15.0 一致。
- 完整 `npm run typecheck`: TS2688，缺少 `vite/client` 类型依赖。
- 生产构建、Windows 实机、浏览器 E2E 未执行（P0 跳过指令）。
- 不能声称已经完成完整 Windows 运行认证。
