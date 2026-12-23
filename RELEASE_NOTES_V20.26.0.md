# VN Simulator V20.26.0 发布说明

**唯一代码基线：** V20.25.0（SHA-256：`f1621ee52b5de280749e9b15140c9fe03dbcc66b564c7c74b3ffbea1640c0210`）  
**本轮重点：** P1-A 旧档身份/背包迁移审计 + P1-B CharacterId/GameClock 写入边界  
**存档 Schema：** 25（不变）  
**EP cap：** 195,312,500（不变）  
**IndexedDB 媒体版本：** 6（不变）

## 1. 本轮实现

### 1.1 P1-A：旧存档身份和 NPC 个人背包迁移

- 保留 ECSManager 既有的确定性旧角色 ID 规则：`createLegacyCharacterId(legacyEntityKey, characterName)`。本轮回合快照预检显式使用相同的原始实体键和原始姓名，不 trim 后另算 ID，避免预检 ID 与实际 hydrate ID 不一致。
- 角色存档加载时验证 protagonistId 必须能解析到真实实体；不能静默把损坏引用改成空主角。
- 新增 `domain/characterSaveMigration.ts`，支持旧 NPC 个人背包以显示姓名为键的迁移。只有姓名唯一且目标 CharacterId 合法时才迁移；未知角色、重复姓名、重复目标键、孤儿 CharacterId 和无效 ID 全部拒绝。
- 主角全局背包和 NPC 个人背包是不同存储责任。若 NPC 背包表包含主角所有者，迁移直接拒绝，不会悄悄挪动或复制物品。
- 启动时等待角色、主角背包、NPC 个人背包、世界、关系、日志和回合历史等 Store hydrate；先恢复中断回合，再执行旧背包身份迁移。
- 迁移前统一校验主角全局背包、NPC 背包、全体角色装备中的 ItemInstance ID 唯一性。发现重复/冲突时不自动合并、不丢弃数据，阻止启动等待人工恢复。
- 迁移先在内存构建新容器映射，再写入持久化；持久化失败尝试恢复原映射并重新 flush；若补偿也失败，抛出 AggregateError 阻止启动。
- `turnTransaction.applySnapshot` 将身份规范化、旧 owner-key 迁移和全局物品所有权检查前移到任何 Store/ECS 变更之前。预检失败时保留原实时世界，不会半恢复。

### 1.2 P1-B：CharacterId 正式写入与 GameClock 内部约束

- 角色 Store 的主角设置、新增/更新、删除、资料修改、改名、清空和角色媒体更新等低层同步写入口均要求存在已持久化的父事务写入上下文。
- `beginTurnTransaction` 只有在回滚快照成功持久化后才暴露写入上下文；准备失败会清除本地上下文和事件事务标识。
- `_internal_addOrUpdateCharacter` 仅按 CharacterId 识别既有实体。无 ID 的同名写入不会悄悄更新旧人物，而会由 ECS 名称冲突校验拒绝；改名必须走正式重命名命令。
- 新增 `updateCharacterByIdAuthoritatively`，手动人物资料编辑和 AI 信息刷新优先使用 CharacterId，并通过 entityVersion 拒绝过期 AI 结果。
- 兼容旧调用仍可传姓名，但必须唯一匹配；同名/无匹配一律拒绝，不做名称猜测。
- `_advanceTime`、`_initializeGameClock`、`_setLastNpcUpdate` 必须在活动父事务内执行；时间只通过 `world.advance` 核心推进。
- NPC 模拟时间游标新增纯规则 `advanceNpcUpdateCursor`，只允许在当前世界时间内单调向前；世界时间回退由快照恢复，不通过游标 setter 反向推进。
- `_setStoryHistory` 不再附带重置游戏时间/起始年份/模拟游标的副作用。空剧情记录时修正 UI 阶段也不再静默清零权威世界时间。
- 月度 NPC 更新即使没有关注 NPC，也会推进已完成周期的 lastNpcUpdateInHours，避免后续每个 world.advance 重复触发同一轮空模拟。

## 2. 本轮发现并修复的风险

1. 回合快照恢复曾在 live ECS 和主背包更新后再检查 NPC 背包 ownership；若旧背包冲突，理论上可能部分应用回退。已将全部迁移/ownership 检查前移。
2. 若预检给旧角色使用的 CharacterId 与 ECS 实际 hydrate 的计算输入不同，旧 NPC 背包可能悬空。已让两处使用同一确定性 ID 算法和相同原始姓名。
3. NPC 个人背包旧数据可能以姓名作键，hydrate 原先拒绝这种键格式。现允许旧键暂存至启动迁移，但不允许在未经唯一映射时写回。
4. 主角背包与 NPC 背包责任不同，旧数据若将主角写入 NPC 容器，现 fail-closed。
5. GameClock 游标原先允许向后写入，可能重复结算相同时间片。现用单调游标规则拒绝回退。
6. 月度检查在没有关注 NPC 时不推进游标，可能重复触发。现仍在当前 `world.advance` 父事务中推进游标。

## 3. 回归与静态验证

- `npm test`：完整历史测试链单次执行通过，包含 V20.26 P1-A/P1-B 新增规则与源码守卫。
- `npm run test:v226-p1ab`：独立通过。
- 151 个 TS/TSX 异步上下文扫描：0 违规。
- 150 个非声明 TS/TSX 文件语法转译：0 诊断。
- 14 个关系/双模式受保护文件：与 V20.25.0 字节级一致。
- 最终 ZIP CRC 和必需负载检查通过；从最终 ZIP 解压到全新目录后再次执行完整 `npm test`，通过。

## 4. 未通过/未执行验收（如实记录）

- `npm run typecheck` 被当前环境缺少 `vite/client` 类型定义阻断（TS2688）。
- `npm run build` 被当前环境缺少 Vite 可执行文件阻断。
- npm 离线缓存缺少 `@google/genai` registry 元数据，无法生成完整 lockfile；未伪造 `package-lock.json`。
- 真实浏览器 IndexedDB、跨标签并发、浏览器崩溃/配额耗尽恢复和 Windows 实机 E2E 未验证。
- 因上述依赖与实机环境缺失，本版是已完成源码/自动化回归与独立解压回归的 Windows 源码安装包，不宣称已通过完整运行认证，也不是便携 EXE。

## 5. 阶段推进状态

- P1-A：身份与个人背包旧档迁移的关键路径已审计并加固；其他 Store/导入导出数据的整体迁移清单仍待继续，故不宣称全 P1-A 结项。
- P1-B：角色稳定身份写入及 GameClock 子域加固；其他世界位置、国家/城市/势力、NPC 调度、旧兼容写入调用来源仍需继续逐项审计，整体 P1-B 保持部分完成。
- P1-C/P1-D/P1-E/P1-F 不提前开发、不宣称完成。
- 后续顺序不变：P1-B → P1-C → P1-D → P1-E → P1-F → P3 → P4 → P5 → P6 → P2。
