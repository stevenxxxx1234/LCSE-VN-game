# 关系写入、读取与 Readback 边界矩阵 — V20.61.8

| 路径 | 命令 / origin | 实际写入语义 | 事务与证明限制 |
|---|---|---|---|
| `syncRelationshipPair` | `relationship.set` / `relationship:sync-pair` | 两侧 Character.relationships 替换为本次提交类型集合；affinity 只抬到至少类别 bonus；Edge.setTags 替换 pair 标签集合 | 独立调用开事务，嵌套加入父事务；Journal 不是逐标签 before/after 证明 |
| `removeAffinityPair` | `relationship.remove` / `relationship:remove-pair` | 删除双方 affinity，可选删除双方 relationship rows；删除整个 Edge | `clearRelationships=false` 可保留 Character 标签；无 per-tag ended/tombstone |
| `markCharactersAsMet` | `relationship.set` / `relationship:characters-met` | 缺失时建立双向 0 值 affinity 行；Edge.met=true、sources 增加 `meet`；不加标签 | 不覆盖已存在行；0 值行存在与行缺失不同 |
| Character projection reconcile | `relationship.set` / `relationship:reconcile-character-projections` | 从 Character.affinities/relationships 投影当前 pair；两侧标签 trim+去重；prune orphan Edge；投影 pair.met=true | 这是当前态投影，不是历史重放；删边无 tombstone；可将旧 met=false 提升为 true |
| Generic Character ingress | `character.create/update` / caller origins | 完整 Character payload 可带 affinity/relationship 字段；partial update 受既有 policy guard | 命令摘要记录字段名/来源，不记录所有完整行 |
| Gift goodwill | `item.transaction` / `item-gift:recipient-goodwill` | 只改变接收者→赠礼者单向 affinity；不建标签、不建立 met | 准入时已要求 met=true 且双方 affinity 行存在；不是独立关系事件 |
| Story/Interaction affinity | `character.update` / interaction projection | 更新 Character.affinities，之后同步 Edge 投影 | 保留既有共享好感与模式 delta，不是 TypedRelation 写入 |
| Passive affinity drift | `character.update` / `world:passive-affinity-drift` | 更新符合条件角色的 affinity；不创建/结束标签 | 保留原漂移公式、资格与时机 |
| Protagonist-exclusive clear | `character.update` / `character-policy:protagonist-exclusive` | 按既有女性 NPC 主角专属规则清理其对其他男性 NPC 的两侧关联与 Edge | 作为政策事务副作用，不推广为一般关系删除规则 |
| Rename | `character.rename` | 重写姓名引用、重键 Edge；端点顺序变化时交换方向值；保留 CharacterId | 仍使用 display-name key；无 stable RelationId before/after proof |
| Permanent purge | `character.purge` | 清理幸存角色关联、移除 Character 并 reconcile | 外层事务涵盖嵌套 pair 删除；无逐边 tombstone |
| World initialize/reset | `world.initialize` / `world.reset` | 清理关系 Store 并初始化/重置世界 | 没有逐边删除事实，也没有 WorldId/ResetEpoch 写入 |
| Low-level RelationStore | `upsertEdge/setTags/setAffinity/removeEdge/reset` | pair-level tags、方向 affinity、met、sources；删除/重置整条 Edge | Store 本身不打开 GameCommand/TurnTransaction，调用者承担边界 |
| Dormant legacy paths | `migrateFromCharacters` / `relationshipSync.ts` | 存在旧式直接写入代码 | 本基线未发现生产调用者；禁止重新接线 |

## Readback 边界

当前可读回 Character rows、RelationEdge 当前状态和事务后的 Store 状态，但没有每个 tag/关系 episode 的稳定身份、有效时间、结束 tombstone、完整 before/after hash 或逐关系因果链。DomainEventJournal 参数摘要/保留上限/截断和缺口也不足以补造历史。未来迁移必须分离：事务提交证明、权威 Store Readback、Character projection Readback、事件因果证据和 tombstone 完整性。
