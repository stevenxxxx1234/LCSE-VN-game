# P1-B 权威写入路径登记表 — V20.25.0

## 审计范围与结论

基线：VN Simulator V20.24.0。此登记表用于追踪权威状态从 UI/AI/模拟器进入 Game Domain 的真实写入路径；不是“已有命令类型”清单。只有完成稳定 ID、预检、expectedVersion、幂等、事务、失败恢复、旧档迁移和正反例测试的完整路径才可标记为完成。

本轮只推进 P1-B 的一部分：

- Country / City / Faction 写入提交前补齐并校验稳定 ID；重复 ID 直接拒绝，不按显示名称合并。
- 战斗参与者查找改为只接受 CharacterId，不再允许姓名兜底。
- 时间与角色写入入口现状登记，剩余收口不冒充完成。

P1-B 仍为“部分完成”，P1-C 至 P1-F 未提前完成。

## 领域写入路径

| 领域/权威字段 | 当前主要写入入口 | 命令/事务边界 | 当前状态与风险 | 下一步验收 |
|---|---|---|---|---|
| Character 实体/属性 | `useCharacterStore._internal_setProtagonist`、`_internal_addOrUpdateCharacter`、`_internal_updateCharacter` | Store 内部使用 GameCommandExecutor；是否有持久化快照取决于调用方是否处于父事务 | 部分完成。内部同步方法本身不创建快照；存在被服务、交互引擎和 UI 直接调用的多类入口 | 建立统一 CharacterMutationService；列全调用点；独立 UI 编辑必须走 `updateCharacterAuthoritatively`；内部投影写入只允许加入活动父事务；按 CharacterId 做 expectedEntityVersion |
| Character 删除/身份 | `_internal_removeCharacter`、`characterLifecycle.purgeCharacterCompletely` | 完整删除服务以 `executeAuthoritativeMutation` 建立父事务；Store 内部删除是同步 GameCommand | 部分完成。全维度清理已有，但 `_internal_removeCharacter` 仍是低层同步入口，必须证明调用方均在父事务中 | 为删除服务增加调用来源审计；删除前验证事务上下文；覆盖角色/关系/势力/任务/记忆/历史/背包/装备/立绘引用正反例 |
| Character 改名 | `authoritativeCharacterService`、`characterLifecycle`、`useCharacterStore._internal_renameCharacter` | 服务层父事务；Store 层执行角色命令 | 部分完成。某些入口参数仍按显示姓名查找；同名/过期引用需要进一步收口 | API 优先使用 CharacterId；名字仅作为唯一匹配的兼容路径；重复姓名拒绝；跨 Store 重命名原子性验证 |
| 国家/城市/势力图谱 | `useWorldStore._internal_setCountries`；调用者包括 `factionIdentityService`、`templateApplier`、`factionAcademyService`、`factionLibraryService`、`professionalService`、`actionHandler` | Store 入口 `commitWorldCommand` → `executeAuthoritativeMutation`；当前轮新增 `normalizeWorldGraphIds` | 本轮部分收口。缺失旧 ID 确定性补齐；重复 ID、空名称、非法人口和超量图谱拒绝；显示名重复仍可合法存在 | 补跨标签并发 expectedWorldVersion 测试；确认所有图谱写入调用均 await；检查导入/恢复旧数据是否使用相同规范化器；测试组织跨城市表示规则 |
| 世界事件/传闻 | `useWorldStore._internal_addWorldEvents`、`addRumorEvent`、`removeWorldEvent`、`confirmWorldEvent`、`confirmAllRumors` | 每个入口 `commitWorldCommand` | 基本具备命令事务；仍需和故事历史/任务/记忆的回退边界一起验证 | 事件 ID 去重；回退恢复事件、传闻和确认状态；AI 重试不重复插入 |
| 游戏时钟/起始年份 | `useGameStore._advanceTime`、`_setStartYear`、`_setLastNpcUpdate`；正式推进入口 `actionHandler.advanceTimeAndWorld` | `advanceTimeAndWorld` 以 `world.advance` 建立父事务；核心内 `_advanceTime` 为内部同步写入 | 部分完成。时间推进在单个父事务内驱动年龄、寿命、收益、工资、NPC 日程和关系漂移；Store 内部 setter 本身不建事务，必须禁止外部绕过 | 静态调用点审计；按 commandId 时间区间幂等；长时间推进分片与一次推进结果相同；中途每个子领域故障时完整恢复 |
| NPC 日程/最后模拟时间 | `planNpcScheduleUpdates`、`_internal_checkAndTriggerMonthlyNpcUpdate`、`_setLastNpcUpdate` | 正常由 `world.advance` 父事务包裹 | 部分完成。计划器规则为纯函数；执行写入与跨模块状态应继续统一到 Kernel | 验证离线追赶、跨月/周、NPC 死亡、工作排班冲突、模拟 LOD 和重复执行 |
| 组织身份 | `factionIdentityService`、`characterLifecycle`、`OrganizationAffiliationPanel` | V20.24 已以 `world.countries.set` 和父事务写入 | 基础完成；作为 P1-A 保持，不应由职业/资产字段反向覆盖身份 SSOT | 继续验证旧存档迁移、同名不同 ID、删除角色清理和多角色共享同一组织 |
| 关系/好感/关系类型 | `authoritativeRelationshipService.syncRelationshipPair`、`removeAffinityPair`、`synchronizeRelationEdgesFromCharacters` | `executeAuthoritativeMutation`；RelationEdge 为关系主记录，Character 关系字段为兼容投影 | 部分完成。受保护的旧 `interactionEngine` / `relationshipSync` 仍有直接兼容写入，必须在父事务内后再做投影对账 | 保持两种模式共享同一边；双向关系原子性；同名与重命名；回滚；删除孤儿边；禁止两套 SSOT 分叉 |
| 背包/装备/物品 | `itemTransactionService`、`useInventoryStore`、`useCharacterInventoryStore`、`equipmentRules` | 多数正式获取/装备/转移入口使用交易服务和父快照 | 部分完成，归 P1-C；仍需逐字段登记装备加成、消耗、转移、学习和库存 | 任何物品转移均保证唯一所有者；背包、装备、角色属性和日志同一事务；失败不丢不重 |
| 资金/资产/工资/服务 | `assetTradingService`、`professionalService`、`factionLibraryService`、`factionAcademyService`、`advanceTimeAndWorldCore` | 多数交易使用权威父事务；工资随世界推进 | 部分完成，归 P1-C；跨角色/组织/库存/账本回滚和并发仍需 E2E | 资金守恒；双边账本互为镜像；库存与付款原子；工资按时间区间幂等；合同失效立即停止结算 |
| 任务/记忆/目标/故事历史 | `actionHandler`、`useInteractionStore`、`useJournalStore`、NPC agent service | 若在故事/时间推进父事务内则共享快照；部分 store 有独立持久化 | P1-D/P1-E 部分完成。需证明回退不只撤销文本，还撤销世界、人物、物品、关系、任务和记忆状态 | 事件与投影可重放；回退恢复所有域；任务目标和 NPC 记忆引用有效 CharacterId |
| AI 生成候选 | Gemini / OpenAI-compatible providers → validator / proposal → actionHandler | AI 响应应仅作为候选；正式状态写入仍由程序命令处理 | 部分完成。不同生成场景的 schema/写入入口需继续逐项登记，禁止 provider 直写 Store | 错误结构、过期 worldVersion、越权字段和非法数值全部拒绝；重试不重复执行命令 |
| 存档/事件日志/恢复 | `turnTransaction`、`domainEventJournal`、`domainEventRecovery`、`dbService`、各 Store persist | 已有快照/事务日志/媒体恢复 | P1-F 未结项。真实浏览器崩溃、多标签和配额耗尽尚未验证 | 强制关闭浏览器/断电模拟；冲突标签页；IDB 升级被阻塞；配额耗尽；迁移前备份；校验失败 fail-closed |

## 关键约束

1. `GameCommandExecutor` 提供命令校验/版本/幂等，但不自动等于跨 Store 持久化事务；必须确认其外层存在 `executeAuthoritativeMutation` 或活动 `turnTransaction`。
2. 任何 `_internal_*` 方法都属于低层写入投影；不得从 UI 或 AI Provider 当作普通公开 API 调用。
3. Store persist 不是多 Store 原子事务。多个 Store 变更必须共享同一父快照/提交屏障。
4. 显示名称不是身份。角色使用 CharacterId，世界实体使用 CountryId / CityId / FactionId；重名允许，ID 重复拒绝。
5. AI 可以生成候选文本、实体草案和行动提议，但必须由领域规则预检、版本检查及命令提交后才成为事实。

## 本轮代码证据

- `domain/worldGraphRules.ts`：legacy ID 规范化与重复 ID fail-closed。
- `stores/useWorldStore.ts::_internal_setCountries`：图谱写入在命令提交前规范化。
- `services/combatService.ts::resolveCharacter`：战斗参与者只按 CharacterId 解析，移除姓名兜底。
- `services/authoritativeCharacterService.ts`、`services/turnTransaction.ts`、`services/actionHandler.ts::advanceTimeAndWorld`：本登记表的现有调用路径基准。
