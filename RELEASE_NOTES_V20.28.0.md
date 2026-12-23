# VN Simulator V20.28.0 发布说明

## 基线与决策

- 唯一代码基线：V20.27.0 ZIP，SHA-256 `2603dafd76353dd37a11aa5ec3ed7dafb60ff58c09709832d9be0f2f74b7be2d`。
- 重新审阅了原始两份设计文档及 V20.27.0 代码、测试、阶段路线图和写入路径登记。
- 按用户指定严格顺序，本轮继续 P1-A，不跳到 P1-B/P1-C。
- 本轮只处理一个闭环子域：旧存档导入/导出中的 CharacterId、主角引用、个人背包所有者和物品实例唯一所有权的统一预检，并覆盖回退快照。

## 关键实现

1. 新增 `domain/saveBundlePreflight.ts`，提供 `preflightAndMigrateSaveOwnership`。
2. 修改 `domain/saveBundleContract.ts`：所有 SaveBundle 数据规范化（包括当前格式、旧别名迁移、bundle 创建、bundle 校验）都先执行跨 Store 预检。
3. 主角色 ECS 迁移沿用 `ECSManager.fromJSON` 相同的确定性 ID 生成规则，确保 entity key、原始姓名、主角引用和 NPC 背包 owner key 一致。
4. 利用现有 `migrateCharacterInventoryOwnerKeys` 与 `validateUniqueItemOwnership`，检查主角全局背包、NPC 个人背包和所有人物装备槽的物品实例唯一性。
5. Undo 快照按条执行 `validateTurnSnapshotShape`，拒绝重复快照 ID，并在导入前完成其角色身份和物品所有权迁移/校验。
6. 空主角引用字符串现在视为格式错误，不再被静默降级成 `null`。
7. 空主角指针拒绝被静默转成无主角；规范化 ECS row map 使用无原型对象，确保旧实体 key `__proto__` 不会触发对象原型 setter 或丢失实体。
8. 追加 `tests/v228-save-preflight.test.mjs` 和 source guards，覆盖 prototype-sensitive key 与历史 SaveBundle 样本。

## 失败策略

发现同名或重复身份、无效 CharacterId、缺失/空主角指针、无法解析的背包 owner、孤儿 CharacterId、主角 NPC bag、重复物品 ID、跨容器/装备重复所有权、无效或重复 undo snapshot 时，整包在 `idbWriteManyAtomic` 前失败。不会丢弃、合并或猜测物品归属。`importFullSave` 和导入前备份恢复都通过 `validateSaveBundle`，因此共用本规则。

## 保持不变

- `CURRENT_GAME_SCHEMA_VERSION = 25`，SaveBundle formatVersion 2 不变。
- EP cap、IndexedDB media schema、战斗、关系/双模式逻辑未因本轮修改。
- 保留 V20.27.0 的稳定 CountryId 图谱增量合并。
- 未新增依赖；未生成或伪造 package lock。

## 回归测试

- `npm test`：30 组自动化测试通过（包括完整历史回归链及新增 V20.28 P1-A 预检测试）。
- 新增覆盖：旧身份 deterministic migration、主角引用迁移、NPC 姓名 owner-key 迁移、全局背包/个人背包/装备唯一所有权、孤儿与主角 bag 拒绝、重复 CharacterId/姓名、有效 checksum 下的语义冲突拒绝、undo snapshot 规范化与结构/ID/所有权拒绝。
- 异步上下文扫描：152 个 TS/TSX 文件，0 项违规。
- 当前容器 `npm run typecheck` 因缺少 `vite/client` 类型定义失败；`npm run build` 因 `vite` 可执行文件不存在失败。浏览器 IndexedDB、多标签并发、崩溃/配额恢复、Windows 实机 E2E 未验证。

本交付是 Windows 源码安装 ZIP，不是独立 EXE。阶段仍按既定顺序推进；P1-A 整体仍标记为部分完成。
