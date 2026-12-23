# P1 写入路径登记表 — V20.28.0

| 子域 | 入口/路径 | 当前控制 | 状态与下一步 |
|---|---|---|---|
| P1-A SaveBundle 主档 | `createSaveBundle` / `validateSaveBundle` → `canonicalizeData` → `preflightAndMigrateSaveOwnership` | 统一 CharacterId、protagonist、NPC owner、主背包/个人背包/装备唯一性预检 | 本轮子域通过自动化回归；需其他 Store 深层迁移与浏览器往返验证 |
| P1-A 旧角色 | `ECSManager.fromJSON` / `createLegacyCharacterId` / `saveBundlePreflight` | 旧 key+原始姓名确定性生成 CharacterId；重复/歧义拒绝 | 与 ECS 原始算法同源；P1-A 其余 store 仍未完成 |
| P1-A NPC 个人背包 | `migrateCharacterInventoryOwnerKeys` | 旧姓名键迁移至唯一 ID；孤儿、主角、键冲突拒绝 | 主存档与每条 undo snapshot 均受检 |
| P1-A 物品所有权 | `validateUniqueItemOwnership` | 联合主角背包、NPC bag、角色装备槽；不做静默合并 | 自动化唯一性覆盖；物品完整业务字段和真实导入流程仍需浏览器 E2E |
| P1-A undo 快照 | `validateTurnSnapshotShape` → `preflightOwnershipGraph` | 快照结构、snapshot ID、角色身份和物品所有权 | 主档与历史同规则；长期快照恢复压测待做 |
| P1-A 实际写入 | `services/persistentStorage.ts::importFullSave` | `validateSaveBundle` 在 `idbWriteManyAtomic` 前执行；预检失败无写入 | 代码时序 source guard 通过；真实 IndexedDB 事务故障注入待做 |
| P1-B Character | `useCharacterStore._internal_*`、`authoritativeCharacterService`、`characterLifecycle`、`actionHandler` | ID-first、父快照写入守卫 | 全调用点事务来源及 expectedEntityVersion 覆盖继续审计 |
| P1-B WorldGraph | `useWorldStore._internal_applyWorldUpdate`、`mergeWorldGraphAdditions` | CountryId 稳定合并、同 ID 幂等/冲突拒绝 | V20.27 子域保留；Character.location/城市归属待做 |
| P1-C Item/Economy | `itemTransactionService`、inventory stores、asset/professional services | 局部规则和交易服务已存在 | 跨 Store 原子提交/补偿、账本守恒待做 |
| P1-D Relations/Event | relation/journal/interaction/domain event services | RelationEdge、snapshot/journal 基础存在 | 全链条 SSOT、undo/replay 与事件投影一致性待做 |
| P1-E NPC | ActionProposal、npc agent、world scheduler | 提案/LOD/调度基础 | 提案至正式命令/事件及真实行动待做 |
| P1-F Persistence | `turnTransaction`、journal、IndexedDB、SaveBundle | snapshot、journal、atomic replace 与 pre-import backup 基础 | browser multi-tab/crash/quota/restore 压测待做 |

## 关键时序约束

存档导入的语义预检必须发生在 `idbWriteManyAtomic` 之前。恢复导入前备份同样通过 `validateSaveBundle`，不得有绕过语义验证的入口。任何身份/所有权冲突均应整包拒绝，不能只写入未冲突的 Store。
