# P1-A 旧存档身份与背包迁移审计 — V20.26.0

## 审计目标

依据两份核心方案的稳定身份、权威数据和完整恢复原则，检查 V20.25.0 旧存档在角色身份和 NPC 个人背包方面是否会因缺失 CharacterId、名称键、同名人物、错位的主角指针或物品 ID 重复而串档/丢档。

## 已验证与本轮加固

| 场景 | 处理 | 失败策略 |
|---|---|---|
| ECS 旧角色无 CharacterId | 继续使用 ECSManager 的确定性 `createLegacyCharacterId(entityKey, originalName)` | 无有效名称/重复 ID/重复显示名拒绝加载 |
| 主角指针使用稳定 ID | hydration 时解析到同一 ECS 实体 | 引用不存在时抛错，不静默清空主角 |
| 主角指针为旧版姓名 | 仅通过唯一名称索引解析 | 无匹配或歧义拒绝 |
| NPC 背包用角色姓名作 owner key | 启动时唯一映射至 CharacterId | 同名、未知姓名、冲突/重复目标键拒绝 |
| NPC 背包已用 CharacterId | 确认 ID 属于当前角色后保留 | 孤儿 ID 拒绝 |
| 主角被写入 NPC 个人背包 | 明确拒绝；主角物品应在全局背包 | 阻止启动，不移动/合并物品 |
| 同一 ItemInstance 出现在主背包/个人背包/装备 | 统一 `validateUniqueItemOwnership` 检查 | 所有权冲突拒绝，不删掉任何一份数据 |
| 迁移持久化失败 | 恢复原容器并 flush | 补偿也失败时 AggregateError 并阻止启动 |
| 旧回合快照恢复 | 预先计算身份、迁移 owner key、校验物品所有权 | 预检通过后才替换 ECS/Stores，预检失败不改动 live state |

## 关键实现

- `domain/characterSaveMigration.ts`
- `services/characterIdentityMigrationService.ts`
- `services/ecsManager.ts::fromJSON`
- `stores/useCharacterInventoryStore.ts::normalizeContainerMap`
- `services/turnTransaction.ts::applySnapshot`
- `App.tsx::initializeApp`

## 兼容边界

- 存档 Schema 维持 25，无破坏性字段迁移。
- 旧 ECS `entityKey` 和 Character `name` 的组合仍按历史算法派生 ID；恢复预检与正式 ECS hydrate 必须使用相同原始字符串，不 trim 后另算。
- 同名不同实体无法安全自动关联，因此 fail-closed；不按名字合并人物或容器。
- NPC 个人背包表只保存 NPC owner；主角主背包依旧使用全局 inventory store。
- 本轮仅覆盖 Character/ECS/角色个人背包这一组旧档关系，并不证明所有历史 Store、全部导入导出格式的迁移都已经结项。

## 验收状态

纯规则/源码测试覆盖确定性 ID、已存在 ID 保留、重复 ID/姓名拒绝、姓名键背包迁移、未知 owner、冲突 owner、孤儿 ID、主角 owner 拒绝、GameClock 旧字段默认和非法值拒绝、ECS 失败 hydrate 不覆盖已有实例，以及 snapshot 恢复预检先于 live ECS 替换。完整 `npm test` 与最终包独立解压 `npm test` 通过。浏览器真实 IndexedDB 历史存档实测仍待 Windows/浏览器环境完成。
