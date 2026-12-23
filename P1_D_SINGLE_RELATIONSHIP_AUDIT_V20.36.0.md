# P1-D 关系模型纠偏审计 — V20.36.0

## 发现的问题

V20.17/V20.18 曾将 `normal/erotic` 作为 `Character.affinities` 的 `track` 元数据保存，并让 `mapAffinityValueToState` 按 track 返回不同关系状态；V20.34 被动漂移还只处理 `normal` 记录。虽然 RelationEdge 仍是一条人物对边，但角色投影可能保留同一目标两条轨道记录，且情爱来源记录不参与被动漂移。

这与用户确认的规则冲突：同一个人物、同一套关系、同一方向关系数值；剧情/情爱只是行为模式，只有本次数值变化公式不同。

## V20.36 修正

- 正式 `AutonomousAffinityRecord` 删除 `track`。
- `RelationshipState` 删除 AFFECTION/INTIMACY/TRUE_LOVE/ETERNAL 情爱专属状态，统一由一套数值阈值映射。
- `RelationEdge` 删除 `aToBTrack/bToATrack`；旧 Store hydration、图迁移、改名、完整存档预检剥离旧字段。
- `normalizeAffinityRecords` 以 targetName 去重，最后写入投影值为兼容值，重新计算统一状态；无变化的 canonical record 保留引用。
- `updateAffinitiesFromStory` 对同一目标只更新一条记录；情爱模式仅当 source/target 之一是 protagonist，另一方是女性 NPC 时，才将本次 delta 乘以 1.5。正负变化都按倍率调整，最终夹限 [-100,100]。
- 被动漂移不再筛选 normal track，对所有符合既有条件的已存在关系更新同一共享值；仍不创建陌生关系，仍尊重主角专属规则。
- ECS hydration、Character Store 更新、存档导入预检及 undo snapshot 预检都统一规范化旧重复记录。

## 兼容迁移策略

旧记录重复时采用最后一条 affinity row，因为旧版 `buildRelationshipPairProjections` 对同一方向本来就是按数组顺序最后写入覆盖。这能最大限度保留旧系统实际投影到 RelationEdge 的数值。禁止取平均，禁止把旧情爱数值再单独保存。

旧 `state` 字段不直接信任，按最终共享数值重新映射。旧 `track` 只作为读取时识别的兼容字段，规范化输出中不存在它。

## 验收

- 旧重复记录折叠为单条且保留最后写入值。
- Story delta=10，Erotic delta=15；同一方向记录接收变化，不生成第二条记录。
- erotic multiplier 只作用于 protagonist↔female NPC；NPC↔NPC 与 male target 不使用该倍率。
- 关系改名时双向值正确交换，旧 track 字段被剥离。
- 旧 RelationEdge 和完整存档预检移除旧 track 元数据。
- 旧 ECS save hydration 产出单条共享记录。
- 被动漂移可更新旧 erotic 来源的共享关系值。
- 14 个保护文件审计通过，历史未批准文件保持原哈希。
