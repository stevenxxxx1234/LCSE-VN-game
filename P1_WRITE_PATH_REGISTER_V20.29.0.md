# P1 写入路径登记表 — V20.29.0

| 子域 | 入口/路径 | 当前控制 | 状态/下一步 |
|---|---|---|---|
| P1-A SaveBundle 主档 | `createSaveBundle` / `validateSaveBundle` → `canonicalizeData` → `preflightAndMigrateSaveOwnership` | CharacterId / protagonist / NPC owner / item ownership + relation/journal/world-event semantic preflight | Node contract 通过；浏览器 IDB round-trip 待做 |
| P1-A 角色和所有权 | `domain/saveBundlePreflight.ts::preflightOwnershipGraph` | ECS 稳定 ID、主角、NPC owner、全背包/装备唯一物品所有权 | V20.28 子域保留 |
| P1-A RelationEdge | `normalizeRelationEdges` | 端点/key/id、一致性、方向迁移、有限范围、重复边、标签来源检查 | V20.29 自动化测试通过；分隔符 `::` 名称失败关闭 |
| P1-A Goal/Rumor | `normalizeJournalState` | 确定性缺失 ID 迁移、唯一 ID、trackedGoalId 引用解析 | V20.29 自动化测试通过 |
| P1-A WorldEvent | `normalizeWorldEvents` | legacyEventId 兼容、turn/status/description、唯一 ID | V20.29 自动化测试通过 |
| P1-A undo snapshot | `preflightTurnHistory` → `normalizeSnapshotPersistentGraph` | 角色/物品 + 关系/任务/事件使用同一规则 | 导入预检通过；实时 applySnapshot 也执行相同检查 |
| P1-A runtime rollback | `turnTransaction.applySnapshot` | 任何 ECS/Store 写入之前先规范化关系/日志/事件 | source guard 通过；浏览器 crash/restore 测试待做 |
| P1-B Character | `useCharacterStore._internal_*` / authoritative service | ID-first + 写入守卫 | 全调用点事务来源与 expectedEntityVersion 完整覆盖待审 |
| P1-B WorldGraph | `useWorldStore` / `mergeWorldGraphAdditions` | CountryId stable merge/replay/conflict reject | V20.27 子域保留；Character.location 稳定引用待做 |
| P1-C Item/Economy | inventory / equipment / wallet / stock / contract / ledger | 局部规则存在 | 跨 Store 原子提交、守恒、幂等、补偿注入未完成 |

## 统一时序要求

SaveBundle 任一语义预检必须在 `idbWriteManyAtomic` 前完成。回退快照必须在 `ecsManager.fromJSON`、URL 释放和任意 Store 写入前完成全部身份、物品、关系、任务及世界事件检查。任何冲突拒绝整个对象，不执行部分恢复。
