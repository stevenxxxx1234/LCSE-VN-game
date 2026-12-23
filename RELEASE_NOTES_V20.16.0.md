# VN Simulator V20.16.0 发布说明

**基线：** V20.15.0  
**版本：** 20.16.0  
**Schema：** 25（不变）  
**EP 上限：** 195,312,500（不变）

## 1. 本轮目标与范围

依据《动态世界游戏系统架构设计方案》《游戏内容完整优化表》和 V20.15.0 路线图，本轮严格按用户新顺序先推进第一优先级 P1：关系、世界时间、势力/世界数据及持久化恢复的权威写入收口。P3 遗迹/典籍/专业服务市场、P4 技能战斗、P5 企业经济、P6 NPC 行动和 P2 继承均未抢跑实现；P2 自动继承人与遗产 UI 继续延期。

## 2. P1 实施内容

### 2.1 统一命令与事务生命周期

- 新增 `domain/transactionBoundary.ts`，把 begin → execute → commit / rollback 生命周期抽离为可注入纯函数。
- 新增 `services/authoritativeMutation.ts`，统一构造并预检 GameCommand；先查已提交命令的幂等结果，再允许执行前置操作；没有父事务时建立跨 Store 回退快照，有父事务时加入父事务，不再嵌套第二份快照。
- 提交失败会进入回滚；若回滚本身也失败，保留原始错误和回滚错误为 `AggregateError`，由恢复快照继续处理。
- 领域事件继续使用已存在的持久化日志与交易状态协调，不把 AI 输出或 UI 状态视为正式游戏结果。

### 2.2 世界、势力与时间

- `useWorldStore` 的世界事件、传闻、确认/删除、国家/城市/势力、修行体系映射和重置写入口改为异步命令式写入，调用方等待提交完成。
- `advanceTimeAndWorld()` 改由 `world.advance` 权威命令包住，推进时钟、NPC 日程、年龄/寿命、工资、被动收益、关系漂移和世界事件更新处于同一个父快照事务。
- `_advanceTime()` 仅保留在事务化时间推进核心中调用，避免其他路径直接推进世界时钟。

### 2.3 关系与角色生命周期

- 新增 `domain/relationshipProjection.ts` 和 `services/authoritativeRelationshipService.ts`。
- 关系双方的角色侧关系标签/方向好感，与共享 `RelationEdge` 图在同一事务中更新；初次相遇、双向删除、故事关系变化后的投影同步、角色删除后悬空边清理均走命令入口。
- 保护中的 `services/relationshipSync.ts` 与 `services/interactionEngine.ts` 没有修改；在其写入后由外层权威服务进行投影协调，避免改动两种交互模式的底层规则。
- 新增 `services/authoritativeCharacterService.ts`，将角色面板常见资料/属性编辑纳入快照事务，同时保留 CharacterStore 原有的字段清洗、数值归一和衍生属性计算。

### 2.4 持久化、损坏恢复与删除语义

- `useGameStore`、`useCharacterStore`、`useTurnHistoryStore` 的关键持久化读写失败向上抛出，不再将 IndexedDB 失败伪装成空存档或吞掉写入错误。
- IndexedDB 读取异常不回退到可能过期的 localStorage 镜像。
- 新增持久化删除墓碑：删除 IndexedDB 键时同时写入 tombstone；读取时 tombstone 优先，旧 localStorage 镜像不能复活已删除数据；后续正式写入会清除 tombstone。
- 新增 `domain/domainEventRecovery.ts`：仅当事件日志键确实不存在时才返回空日志；JSON/Schema 损坏时拒绝以空日志继续。
- 损坏日志原始内容先复制到独立隔离键；隔离失败时也保留双重错误。启动恢复失败会明确锁定游戏写入、阻止继续创建世界或执行行动。
- 媒体库/立绘加载错误仍作为非权威 UI 资源错误处理，不会因单张图片加载失败锁定正式世界状态。

## 3. 自检中发现并修复

1. GameCommand 的持久化恢复缓存存在重复写入同一 Map 项的冗余语句，已清理。
2. 事件日志损坏原先会隔离后继续启动并重建空幂等缓存；改为保留原文后 fail-closed。
3. IndexedDB 删除后 localStorage 镜像删除失败会留下旧值；增加 tombstone 阻止镜像复活。
4. 角色信息手动修改原有多个 UI 路径没有独立快照；常用角色面板编辑改用事务适配服务。
5. 世界时间推进过去由单个 Store 写时钟，其余领域更新分散；现由一个 `world.advance` 外层命令协调。

## 4. 验证

- `npm test`：18 组测试命令全部通过（包含 V20.1—V20.15 原有回归、本版事务生命周期/关系投影、源代码边界审计和损坏事件日志恢复测试）。
- TypeScript 5.8.3 语法转译扫描：129 个非声明 TS/TSX 文件，0 诊断，0 转译失败。
- 14 个关系/双模式/成人内容保护文件相对 V20.15.0 基线 SHA-256 全部一致。
- `npm run typecheck`：被工作区缺少 `vite/client` 类型阻断（TS2688）；完整应用类型检查未获得通过。
- 生产构建、Windows 实机、浏览器 E2E 按用户此前 P0 跳过指令未执行。
- 最终 ZIP 在全新目录解压、CRC 验证并执行同一套 `npm test`；不把源代码专项测试等同于 Windows 完整运行认证。

## 5. 明确边界

- P1 为已扩展事务内核与关键入口迁移，不代表全项目所有 Store 都只允许一种写入口；角色 Store 仍存在部分同步写操作和初始化/媒体副作用路径待审计。
- Zustand 多 Store 由快照、事件日志和持久化屏障协调，仍不是 SQLite/WAL 等单一物理 ACID 数据库。
- 浏览器进程崩溃、真实 IndexedDB 磁盘/配额故障和跨设备恢复尚未实测。
- P3/P4/P5/P6/P2 的剩余内容按路线图执行，未完成的功能不会以“已有 UI”或“有 API”冒充完成。
