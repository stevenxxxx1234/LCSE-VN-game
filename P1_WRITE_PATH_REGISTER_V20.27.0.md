# P1 权威写入路径登记表 — V20.27.0

基线：V20.26.0。原则来自《动态世界游戏系统架构设计方案》的稳定 ID、GameCommand、单一权威内核、GameClock、快照/日志和幂等设计，以及《游戏内容完整优化表》对人物、世界、数值、交易和存档真实闭环的要求。

| 子域 | 实际主要入口 | V20.27 状态 | 尚缺/下一步 |
|---|---|---|---|
| P1-A 角色身份 | `ECSManager.fromJSON`、`createLegacyCharacterId`、`characterIdentityMigrationService`、NPC personal inventory storage | 旧 ECS ID 与 NPC 背包 owner-key 迁移已加固；冲突 fail-closed | 其他 Store/关系/任务/媒体旧档导入清单，完整导入导出往返实测 |
| P1-B Character | `useCharacterStore._internal_*`、`authoritativeCharacterService`、`characterLifecycle`、`actionHandler.updateCharacterInfo` | 低层同步写入要求 parent snapshot；AI/手动资料编辑 CharacterId-first；name-only upsert 不再覆盖旧人 | 为全部直接调用点建立 owner transaction 证明；逐步改用纯 CharacterId 接口；命令中 expectedEntityVersion 全面覆盖 |
| P1-B WorldGraph | `useWorldStore._internal_applyWorldUpdate`、`_internal_setCountries`、`mergeWorldGraphAdditions` | V20.27 按稳定 CountryId 合并；同名异 ID 保留；相同 ID 相同内容幂等；相同 ID 不同内容及嵌套 ID 冲突整批拒绝 | Character.location 的 CountryId/CityId 稳定引用；世界移动/势力归属和 NPC 位置日程领域命令 |
| P1-B GameClock | `advanceTimeAndWorld`、`advanceTimeAndWorldCore`、GameStore setters | 内部推进/初始化/cursor setters 受父事务 guard；cursor 单调；单一 `_advanceTime` 调用点 | browser crash/rollback 注入；定时任务/离线追赶全路径确认；把 Clock 命令与世界事件的唯一执行服务收口 |
| P1-B NPC schedule | `worldScheduler`、`_internal_checkAndTriggerMonthlyNpcUpdate` | 月度 cursor 规则修正；time core 父事务 | schedule projection 与真实 NPC 位置/工作执行仍非完整领域命令 |
| P1-C 背包/物品/装备 | `itemTransactionService`、`useInventoryStore`、`useCharacterInventoryStore`、equipment rules | 已有多条交易服务及实例唯一性检查 | 所有装备加成、消耗、掉落、转移、学习跨 Store 统一原子事务/补偿矩阵 |
| P1-C 资金/合同/资产 | `assetTradingService`、`professionalService`、`factionLibraryService`、`advanceTimeAndWorldCore` | 部分双边账本/工资结算已存在 | 角色/势力余额、库存、合同、工资游标、交易日志的并发守恒与故障注入 |
| P1-D 关系/事件/历史 | `authoritativeRelationshipService`、`useRelationStore`、`useInteractionStore`、`useJournalStore` | 关系边表与兼容投影已存在；回合快照覆盖核心 store | 历史、关系、任务、传闻、记忆、多模态引用的完整 undo/redo 和单一 SSOT 对账 |
| P1-E NPC 行为 | `actionProposal`、`npcAgentRules`、`worldScheduler`、actionHandler | 候选、规则及 LOD 基础存在 | 所有 ActionProposal 必须经验证→命令→事件→状态提交；禁止直接 Store 写；实际工作/交易/组织行动 |
| P1-F 持久化 | `turnTransaction`、`DomainEventJournal`、IndexedDB stores、save bundle contract | 事件日志、快照、媒体恢复及存档校验存在 | browser multi-tab、crash/quota、导入失败恢复、迁移回滚、长周期压力测试 |

## P1-B 角色 Store 低层入口守卫

- `_internal_setProtagonist`
- `_internal_addOrUpdateCharacter`
- `_internal_removeCharacter`
- `_internal_updateCharacter`
- `_internal_renameCharacter`
- `_internal_clearAllCharacters`
- `_internal_setCharacterImage`

上列方法只作为低层投影写入使用；它们不自己建立父事务。没有已持久化父事务上下文时必须抛错。独立 UI/API 修改应使用 `executeAuthoritativeMutation` / `updateCharacterByIdAuthoritatively`。

## 结项判定规则

某一行只有同时满足以下条件，才允许标为完成：稳定 ID；明确权威字段；全量正式写入口清单；expectedVersion；command/idempotency；事务边界；失败回滚/补偿；旧档迁移；成功与拒绝用例；独立解压测试；真实浏览器/Windows E2E（涉及的功能）。仅有 UI、Store guard 或测试骨架都不能算结项。


## V20.27 世界图谱增量写入规则

- `_internal_applyWorldUpdate` 不再用 `country.name` 作为唯一去重键。
- 相同 CountryId + 相同内容视为幂等重放；相同 CountryId + 不同内容拒绝整批。
- 不同 CountryId 的同名国家/区域允许并存。
- Country/City/Faction ID 合并后统一预检；任一层级碰撞都不修改 live Store。
- 缺少根 ID 且完整结构相同的旧格式候选按重放处理；要创建内容相同的独立国家，必须提供明确且不同的 CountryId。
- 正式提交继续经过 `world.countries.set` GameCommand 和父快照，不新增 Store 直写旁路。

本轮尚未完成 Character.location 稳定引用、全量角色写入 callsite provenance、世界移动/归属命令及浏览器多标签验证；P1-B 仍为部分完成。
