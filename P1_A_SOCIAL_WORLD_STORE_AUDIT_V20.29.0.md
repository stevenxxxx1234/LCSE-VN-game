# P1-A 关系/任务日志/世界事件存档审计 — V20.29.0

## 审计基线

唯一代码基线是 V20.28.0 最终源码 ZIP：
`VN-Simulator-V20.28.0-Windows-Source-Install.zip`
SHA-256：`3015e6c43c9e5ff5bfb9e2ab7bc9015c2817ca04549524dadf8af8ee4a531b28`。

依据两份原始设计方案：稳定 ID 和唯一权威事实；存档必须可验证、可迁移、可恢复；关系与世界事件必须维持跨 Store 一致性；AI/文本不能绕过 Game Domain 的数据规则。

## V20.28 原状与风险

`domain/saveBundleContract.ts` 对关系边只检查 `edges` 是否为 object，对 Goal/Rumor 只检查数组，对 WorldEvent 只检查数组。`turnSnapshotContract.ts` 同样对这三类数据执行了浅层容器检查。故格式正确但语义错误的关系端点、好感值、trackedGoalId 或事件 ID 可能通过导入，也可能在回退时写入 Store。

## V20.29 改动

新增 `domain/persistentGraphPreflight.ts`：

1. `normalizeRelationEdges`
   - 端点必须为有界非空文本，端点不得相同。
   - 必须匹配当前 `a::b` 持久化键约定；旧反序端点可重排，并交换方向值。
   - ID、map key 和端点不一致时拒绝；重复边拒绝。
   - `aToB` / `bToA` 必须为有限数且位于 [-100,100]。
   - tags/sources 有界校验并稳定去重；旧字段缺失时提供安全默认。
   - 名称包含保留分隔符 `::` 时拒绝导入/恢复，因为当前旧键算法可能发生不同人物对的键碰撞；本轮未改变 RelationStore 公共键格式。

2. `normalizeJournalState`
   - string 描述行和缺 ID 行生成确定性迁移 ID。
   - 目标、传闻描述和 ID 均受数量/长度限制；重复 ID 拒绝。
   - `trackedGoalId` 可按 ID 或唯一旧描述解析，模糊/孤儿引用拒绝。

3. `normalizeWorldEvents`
   - 缺 ID 复用 `useWorldStore.legacyEventId` 的精确投影格式。
   - `turn` 必须为非负安全整数，description 有界非空，status 限定为 player/rumor/confirmed。
   - 重复事件 ID 拒绝。

## 接入与原子性

- `saveBundlePreflight.preflightMainSave` 在 SaveBundle canonicalize 中规范化关系、日志和世界事件 Store。
- `preflightTurnHistory` 对每条回退快照重复执行相同规范化。
- `turnTransaction.applySnapshot` 在 `ecsManager.fromJSON`、任何 URL/Store 写入之前调用 `normalizeSnapshotPersistentGraph`；实际回退不会把无效关系/日志/事件状态发布到 Store。
- `createSaveBundle`、`validateSaveBundle`、`importFullSave` 和 pre-import backup restore 原本共用 canonicalize/validation 路径，因此没有新增可绕过的导入入口。

## 测试和边界

新增：
- `tests/v229-p1a-social-world-preflight.test.mjs`
- `tests/v229-p1a-social-world-source-guards.test.mjs`

完整 npm test 31 组通过；新用例覆盖旧反序关系键、方向反转保护、无效好感/重复边、旧 Goal/Rumor ID、tracked goal 模糊引用、世界事件 legacy ID/status/turn、snapshot 同规则校验和运行时恢复源码顺序。

本轮没有完成成人状态卡/媒体 Store 深层迁移、真实 IndexedDB 浏览器导入导出往返和恢复故障注入。故 P1-A 整体仍为部分完成。
