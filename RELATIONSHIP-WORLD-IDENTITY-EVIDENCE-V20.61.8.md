# 关系世界身份与命名空间证据 — V20.61.8

## 结论

当前源码没有建立关系对象可安全使用的全局世界命名空间。此结论是“NOT ESTABLISHED”，不是要求立即新增 WorldId，也不是授权将某个现有数字/实体 ID 当作 WorldId。

| 证据对象 | 当前状态 | 允许得出的结论 | 禁止推导 |
|---|---|---|---|
| GameWorld / WorldId | NOT ESTABLISHED | SaveManifest / GameState 没有稳定根 ID 合同 | 不从 save key、文件名、checksum、时间戳补 ID |
| worldVersion | PERSISTED_VERSION_NOT_NAMESPACE | 权威写入版本，支持并发检查及快照恢复 | 不用于 PairId/RelationId namespace，不等同 epoch |
| ResetEpoch | NOT ESTABLISHED | world.reset/initialize 未发现显式持久化 epoch | 不从时钟归零或清空 Store 推导 epoch |
| CharacterId | ESTABLISHED_FOR_CHARACTER_ONLY | 新角色 UUID；旧档可按 legacy key+姓名确定性兼容；rename 保留 | 不代表跨 WorldId 全局唯一 |
| Country/City/Faction id | ENTITY_ID_NOT_WORLD_ID | 各自世界图节点的实体身份 | 不提升为 GameWorld 根身份 |
| `restartGame` | RESET_TRANSACTION_WITHOUT_EPOCH | 已确认的 world.reset 事务边界 | 不代表 protagonist new-round |
| 主角死亡后新一轮 | NOT_LOCATED_IN_RUNTIME | 当前审计未找到独立运行时入口 | 不猜测是否保留世界、历史、关系或人物 |

## 身份候选门槛（尚未实现）

- WorldId 必须来自游戏世界根身份，并进入明确版本化的 save contract。
- ResetEpoch 必须在真实 world.reset/world.initialize 提交边界中分配、持久化、恢复和回滚；旧档缺失时保持 UNKNOWN。
- CharacterId 继续维持角色自身身份根；关系端点未来应引用 CharacterId，而不是 display name。
- 只有在源代码、旧档样本、事务边界和 Readback 都证明后，WorldId/ResetEpoch 才可进入 PairAggregate/RelationId namespace。
- 主角 new-round 需独立调用链和明确保存/继承规则，不得映射成 world.reset。

## 技术边界

本轮没有 mint WorldId、ResetEpoch、PairId 或 RelationId，没有修改 SaveManifest、save schema、world store 或角色身份生成方式。`relationshipWorldIdentityReadiness.ts` 只记录来源和不能推导的事项。
