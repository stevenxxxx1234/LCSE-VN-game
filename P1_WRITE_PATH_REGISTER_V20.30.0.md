# P1 写入路径登记表 — V20.30.0

| 子域 | 入口/路径 | 当前控制 | 状态/下一步 |
|---|---|---|---|
| P1-A SaveBundle 主档 | `createSaveBundle` / `validateSaveBundle` → `canonicalizeData` → `preflightAndMigrateSaveOwnership` | CharacterId、物品所有权、关系/日志/事件和特殊状态卡语义预检 | 32 组 Node 回归通过；浏览器 IDB 往返待做 |
| P1-A 特殊状态卡 | `normalizeEroticStatusCards` | name-key/characterName、一组确定字段、欲望范围、身体详情类型、统计非负安全整数 | V20.30 新增；主档与快照接入 |
| P1-A undo snapshot | `preflightTurnHistory` → `normalizeSnapshotPersistentGraph` | 角色/物品、关系/日志/世界事件/特殊状态卡共用预检 | 导入预检通过 |
| P1-A 快照捕获 | `turnTransaction.captureSnapshot` | 保存前规范化回退状态，防止把非法当前 Store 写入 undo | 新增并通过 source guard |
| P1-A runtime rollback | `turnTransaction.applySnapshot` | ECS/Store 写入前先规范化所有 snapshot graph 与特殊状态卡 | 预检顺序受 source guard 保护；真实浏览器故障注入待做 |
| P1-A import backup | `persistentStorage.createPreImportBackup` → `validateSaveBundle` | 导入前备份自身先验证为可恢复 bundle | 新增并通过 source guard；浏览器 IDB 故障注入待做 |
| P1-A media DB | `services/dbService.ts` / `portraitAssetService` / `characterImageService` | 独立媒体 DB、事务和恢复基础；Blob 不纳入 JSON SaveBundle | 跨设备 sidecar/资产清单待设计 |
| P1-B Character | `useCharacterStore._internal_*` / authoritative service | ID-first、写入守卫 | 全调用点父事务来源与 expectedEntityVersion 审计待完成 |
| P1-B WorldGraph | `useWorldStore` / `mergeWorldGraphAdditions` | CountryId stable merge/replay/conflict reject | V20.27 保留；Character.location 稳定引用待做 |
| P1-C Item/Economy | inventory / equipment / wallet / stock / contract / ledger | 局部规则存在 | 跨 Store 原子提交、守恒、幂等、补偿注入待做 |

## 统一时序要求

SaveBundle 主档与导入前备份都必须先通过完整语义预检，再执行 IndexedDB 写入；undo snapshot 在 `ecsManager.fromJSON`、URL 回收或任意 Store 写入前完成身份、物品、关系、日志、事件与特殊状态检查。不得在预检失败时执行部分恢复。
