# P1 权威写入审计 — V20.16.0

## 审计口径

审计只区分“已接入代码”“受保护旧路径需外层协调”“仍未迁移”。拥有 GameCommand 类型或 UI 按钮本身不等于完成权威事务。多 Store 快照协调不等于物理数据库 ACID。

## 写入入口与路径

| 写入领域 | 当前入口 | 快照/持久化策略 | 结论 |
|---|---|---|---|
| 世界时间 | `advanceTimeAndWorld` → `executeAuthoritativeMutation(world.advance)` → `advanceTimeAndWorldCore` | 包含全部 ECS 角色、时钟、国家/势力、关系边、角色背包/总背包、日志和交互状态 | 主路径已收口 |
| 世界事件/传闻 | `useWorldStore` async command actions | 独立调用建立回合快照；处于父回合时加入父快照 | 已收口 |
| 国家/城市/势力 | `_internal_setCountries` → `world.countries.set`；内容策略先验证/净化 | 同上 | 已收口 |
| 修行体系映射/世界重置 | `_internal_setCultivationSystemMap` / `reset` | 命令 + 父/独立快照 | 已收口 |
| 关系双方资料 | `authoritativeRelationshipService` 的 set/remove/meet | 双方角色更新与 RelationEdge 投影在同一事务 | 主路径已收口 |
| 关系边协调 | `synchronizeRelationEdgesFromCharacters` | 外层父事务或独立快照；来源是受保护交互引擎变更后的角色投影 | 依赖调用分支覆盖 |
| 角色 purge | `characterLifecycle` 聚合 `character.purge` | 清理双向关系/势力引用/角色实体加入同一父事务 | 主路径已收口 |
| 角色面板常见资料编辑 | `authoritativeCharacterService` | 开始独立快照或加入现有事务，再调用 Store 原有规范化入口 | 常用 UI 路径已接入 |
| Store 持久化 | `idbStorage` + `flushPendingStorageWrites` | IDB 错误传播，提交屏障等待写队列，回滚失败保留 restoring 快照 | 已增强 |
| 领域事件日志 | `domainEventJournal` + `domainEventRecovery` | 启动载入时严格验证，损坏内容隔离并阻断写入 | 已增强 |

## 事务包含的数据

`GameTurnSnapshot` 捕获：
- 游戏时钟、世界版本、阶段、剧情历史和 NPC 时间锚点；
- 全量 ECS 角色实体与主角稳定 ID；
- 主角背包与各 NPC 个人容器；
- 国家/城市/势力、世界事件、修行体系映射；
- 唯一共享 `RelationEdge` 边表；
- 任务/传闻、互动目标、成人模式状态卡等参与游戏回退的状态。

提交顺序：等待 Store 持久化队列 → flush 领域事件 → 标记快照 committed 并持久化 → flush → 最终标记事件 committed。失败时从 pending/restoring 快照恢复，失败的回滚保留快照和锁，启动恢复再次处理。

## 失败注入与恢复检查

本版自动化覆盖：
1. 事务 begin/execute/commit 正常顺序；
2. execute 失败触发 rollback；
3. commit 屏障失败触发 rollback；
4. rollback 也失败时保留原始错误和回滚错误；
5. 双向关系投影、标签合并、数值夹限和悬空端点过滤；
6. 世界时钟仅允许在事务时间核心更新；
7. 事件日志缺失可初始化，合法日志可恢复，损坏 JSON / 错误 Schema / 空字符串必须 fail-closed；
8. 事件日志损坏时启动 UI 锁定游戏写入；
9. 14 个关系/故事/成人保护文件 SHA-256 与 V20.15.0 基线一致。

## 已知残余风险与限制

- CharacterStore 中仍存在同步写入口与旧服务调用方。部分调用本来就在父回合快照内，部分有 GameCommand 但缺少独立快照；尚未证明所有调用都被父事务覆盖。
- 受保护的 `interactionEngine.ts` 保留历史直接角色写入，依赖 story/cruise/interaction 调用分支在其后调用关系投影同步。需要补充浏览器实际路径和异常中断测试。
- `useGameStore` 中有展示/初始化/事件监听器直接更新 Store 投影；虽有些由角色/游戏外层事务覆盖，但还没有逐项归类完毕。
- 图像/媒体资源使用 Object URL、文件存储和事件总线，属于副作用；当前不在所有事务中实现文件系统补偿。
- 当前不是单一物理 ACID 数据库；IndexedDB 对各 Zustand key 的异步写入由应用级快照和屏障协调。
- 尚未在真实浏览器实施 IndexedDB 配额失败、磁盘/浏览器进程强杀、重启和坏块故障注入。自动化测试验证确定性纯规则和源码结构，不能替代这些端到端测试。

## 结论

V20.16.0 完成了 P1 的关键路径收口和持久化/重启失败关闭加强，但 P1 整体仍标记为“部分完成”。下一轮首先继续盘点和迁移所有角色写入口、初始化/AI 结果写入、事件监听器和 Store 直接投影，并扩展跨 Store 故障注入；在此之前不进入大规模 NPC 自主行动实现。
