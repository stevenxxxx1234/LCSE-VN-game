# 关系标签生命周期与基数证据 — V20.61.8

## 当前真实语义

1. `syncRelationshipPair(a,b,types)` 对角色对提交当前标签集合：先移除双方指向对方的所有旧 relationship rows，再写入传入的类型集合；Edge.tags 也由 `setTags` 替换。
2. `normalizedTypes` 对输入执行字符串化、trim、去空、精确去重，并限制最多 32 个；Character projection 则只接受字符串类型，trim 后跨两侧合并去重。
3. `useRelationStore.setTags` 经 `Array.filter(Boolean)` + `Set` 保存当前 pair 标签，不在低层 trim；因此来自低层调用的首尾空格标签可与 Character projection 不一致。
4. CharacterScreen 可以保留 `type:''` 空白草稿行；它不是已确认关系标签。
5. 重复 Character rows 会被投影折叠为一个 pair tag；Edge.tags 本身也去重。重复行不证明重复历史关系 episode。
6. `sources[]` 是旧 pair-level 来源描述；没有 per-tag sourceEventId、validFrom/validTo、relationVersion 或 tombstone。
7. `getRelationTypes` 只读单侧 Character.relationships；婚姻规则读取双方 Character rows 与 Edge.tags；技能传授读取 Edge 标签/方向 affinity；SocialGraph 读取 Edge pair 投影。

## 基数结论

V20.61.7 的 `PairAggregate + TypedRelation` 仍然只是候选方向。当前 `tags[]` 的代码行为是 pair-level active label set，不足以证明一个 tag 对应一个持久独立 TypedRelation 实例。尤其同一标签重新提交、删除后重加、两侧重复、合并投影等情形都没有实例身份或 episode 历史。

因此，本轮不批准 `tagCount -> TypedRelationCount` 的迁移公式。未来可以设计 TypedRelation，但须先用真实游戏业务行为定义：同类型可否并存、相同标签重新建立是否新实例、方向性、持续时间、结束原因、多实例排他性和迁移时的历史未知策略。

## met 的单独语义

- 当前审计的生产写入路径未找到 `met:false` 写入。
- `setTags`、`setAffinity`、`markCharactersAsMet` 和 Character projection reconcile 会写入 `met=true`。
- `buildRelationshipPairProjections` 对任一有效 Character affinity 或 relationship 行都会创建 `met:true` 的 pair projection；不要求双方同时都有 affinity row。
- 旧存档仍可能携带 `met=false`。若同时有 Character 行，reconcile 会将 Edge 投影写成 true。这只能证明当前投影行为，不是历史初遇时间或来源的证明。
- quick gift 准入要求 Edge.met=true 且双方 affinity rows 存在；数值为 0 的行依旧是“存在”。

本轮新增 `assessRelationshipMetEvidence` 只报告这些事实：缺数据为 UNKNOWN；false + 任一 Character 行标为潜在投影冲突；不自动改成 true/false，不推导历史相识。

## 无效载荷与草稿

Character `type` 非字符串和 Edge.tags 中 truthy 非字符串数据现在报告 `INVALID_SOURCE_PAYLOAD`；不能把它们悄悄归入合法空白草稿。合法空字符串 type 仍按 UI 草稿处理。
