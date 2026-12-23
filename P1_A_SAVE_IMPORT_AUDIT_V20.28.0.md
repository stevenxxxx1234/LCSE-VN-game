# P1-A 旧存档导入预检审计 — V20.28.0

## 审计依据

基线：V20.27.0 ZIP（SHA-256 `2603dafd76353dd37a11aa5ec3ed7dafb60ff58c09709832d9be0f2f74b7be2d`）。
设计目标来自《动态世界游戏系统架构设计方案》的稳定身份、唯一权威数据、正式迁移/校验/回滚机制，以及《游戏内容完整优化表》对角色、物品、装备、存档导入导出保持一致的要求。

## 原有缺口

`saveBundleContract` 已有键 allowlist、checksum、各 Store 局部字段形状和旧键迁移。`importFullSave` 也在调用 `idbWriteManyAtomic` 前执行 `validateSaveBundle`。但原规范化步骤没有把 Character ECS、主角引用、主角背包、NPC 个人背包与角色装备看成一个整体进行身份和物品所有权核验。故一份 checksum 正确但同一 ItemInstance ID 同时存在于全局背包和 NPC bag/equipment 的包，可能通过导入验证，待启动迁移或其他流程再暴露冲突。

## V20.28 修复

### 1. 角色身份与主角引用

- 每个 ECS row 必须包含有效角色姓名。
- 缺少 CharacterId 的旧角色，按 `createLegacyCharacterId(legacyEntityKey, originalUntrimmedName)` 迁移，与 `ECSManager.fromJSON` 保持完全一致。
- 有效 CharacterId 必须符合当前格式；重复 ID、重复显示姓名和 ID 冲突均拒绝。
- `protagonistId` 必须是 null/省略或非空字符串，并且若存在必须能唯一指向角色 ID 或唯一旧姓名；旧姓名引用规范化为 CharacterId。
- 空字符串不能被当成无主角状态静默通过。
- 规范化 ECS row map 使用 `Object.create(null)`，保护旧实体 key `__proto__` 等特殊键，避免原型 setter 造成实体静默丢失。

### 2. 背包所有者迁移

- NPC 个人背包 key 若为旧姓名，只能映射到唯一角色；迁移为 CharacterId。
- 已是 CharacterId 的 key 必须引用实际存在的 ECS 角色。
- 不允许主角作为 NPC 个人背包 owner。
- 所有者 key 映射冲突时拒绝，不合并两个容器。

### 3. 物品唯一所有权

调用既有 `validateUniqueItemOwnership`，联合检查：
- 主角全局背包；
- 每个 NPC 个人背包；
- 所有角色装备槽。

缺少 ID、容器内重复实例、跨容器重复实例、背包与装备重复、多个装备槽持有同一实例、孤儿背包引用均拒绝。物品归属冲突不会选择“最后写入者”，也不会静默删一份。

### 4. 回退快照

对 turn history 的每一条 snapshot：
- 验证 `validateTurnSnapshotShape`；
- snapshot ID 必须唯一；
- 使用同一身份算法规范化角色 ID 与主角 pointer；
- NPC owner key 迁移；
- 背包/装备物品 ID 唯一所有权核验。

这样历史回退快照不会成为绕开主存档预检的第二条入口。

## 写入时序

`createSaveBundle` 与 `validateSaveBundle` 的 `canonicalizeData` 均调用预检。`importFullSave` 顺序是文件解析 → checksum/allowlist/结构校验 → 跨 Store preflight/migration → 活跃回合检查、刷新 → 读取旧数据并建立 pre-import backup → `idbWriteManyAtomic`。预检失败发生在任何 IndexedDB 替换写入之前。恢复 pre-import backup 同样先经过 `validateSaveBundle`。

## 回归覆盖

由以下测试覆盖：
- `tests/v228-save-preflight.test.mjs`
- `tests/v228-save-preflight-source-guards.test.mjs`
- `tests/v204-domain.test.mjs` 中的现行和旧键 SaveBundle fixture。

## 尚未完成 / 范围边界

本轮不等于 P1-A 全阶段完成。其他 Store（世界、关系、任务、传闻、媒体、成人状态、域事件日志）仍需逐类审计深层字段约束、旧版迁移、导入导出 round-trip 和恢复补偿。当前预检也不替代完整浏览器 IndexedDB 实测；在缺少浏览器 E2E 的情况下，不能宣称 Windows 运行与真实存档迁移全覆盖。
