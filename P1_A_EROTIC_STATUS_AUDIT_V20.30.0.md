# P1-A 特殊状态卡与导入前备份审计 — V20.30.0

## 审计基线

唯一代码基线：资料库 V20.29.0 最终 ZIP，`VN-Simulator-V20.29.0-Windows-Source-Install.zip`，SHA-256 `797c82d628a3ddb07378d00fecbfe0fca2b2a33a2777f30951be6194b342d4ce`。再次审阅两份原始设计方案、V20.29.0 基线/路线图/写入路径登记表以及 ZIP 内源码。

## V20.29 留存风险

- `visualNovelEroticStatus_v9` 仅检查 `cards` 为对象；卡片内部字段不做语义验证。
- undo snapshot 只检查 `eroticStatus.cards` 是对象；非法 desire、统计值或卡片键与 `characterName` 不一致的数据能通过浅层结构检查。
- `captureSnapshot` 捕获状态后没有使用统一的特殊状态规范化器。
- `applySnapshot` 恢复特殊状态时只做 JSON clone，可能把不合法状态发布到 Store。
- `importFullSave` 虽创建导入前备份，但旧实现未先验证备份自身可恢复；一个语义无效的旧存档可能被覆盖，之后再尝试恢复时失败。

## V20.30 实施

### `normalizeEroticStatusCards`

- 卡片 Map 键是当前 Zustand Store 的显示姓名键；若卡片内 `characterName` 缺失，则按 Map 键确定性迁移；若提供但不一致则拒绝。
- 只接受当前 `EroticStatusCard` 已知字段，拒绝未知字段，避免导入时静默丢弃不明扩展数据。
- 文本字段受长度限制；身体详情的七个字段逐一校验为文本。
- 缺失 `desireValue` 以 20 迁移；显式值必须是有限数且位于 0–100。
- 缺失统计值以 0 迁移；显式统计值必须是非负安全整数。
- 外层卡片映射使用无原型对象，保证 `__proto__` 等姓名键可以作为普通自有属性保存。
- 不自动按姓名绑定/迁移 CharacterId，不清除没有对应活动角色的历史卡片，不擅自删除或合并历史信息。

### 三条状态路径统一

1. `saveBundlePreflight.preflightMainSave` 规范化主存档 `visualNovelEroticStatus_v9.cards`。
2. `preflightTurnHistory` 在每条快照规范化时同时规范化特殊状态卡。
3. `turnTransaction.captureSnapshot` 在记录回退快照前执行相同规范化；`applySnapshot` 在 `ecsManager.fromJSON` 和所有 Store 写入前执行相同预检，并使用预检后的卡片恢复 Store。

### 导入前备份可恢复性

`persistentStorage.createPreImportBackup` 不再只计算 checksum 后直接序列化。它先调用 `validateSaveBundle(candidate, { allowEmpty: true })`，运行与正式导入相同的 Schema、身份、物品、关系、日志、世界事件和特殊状态语义预检。只有返回可恢复 bundle 才允许 `importFullSave` 继续进入 `idbWriteManyAtomic`；否则当前存档键不会被覆盖。

## 回归覆盖

- 特殊状态缺字段兼容默认、零值合法、姓名键一致性。
- desireValue 超界/负值拒绝；统计计数负数/小数拒绝。
- 身体详情非文本、未知卡片字段拒绝。
- `__proto__` 角色名映射保留。
- 主 SaveBundle 和 undo snapshot 都执行同一规范化。
- 有效 checksum 不能绕过语义验证。
- source guards 检查 capture、restore、import backup 的预检顺序。

`npm test` 32 组通过。此项仅完成特殊状态卡的 JSON 持久化语义预检，不代表完成全部成人状态业务规则、人物身份绑定重构或媒体 Blob 迁移。

## 未完成

- 媒体 Blob 仍独立于 SaveBundle；跨设备媒体迁移/sidecar archive 尚未设计和实现。
- 真实 IndexedDB 导入→重载→导出→再次导入 round-trip 尚未执行。
- 失败写入、配额、浏览器崩溃与多标签并发故障注入尚未执行。
- P1-A 其它遗漏 Store 的映射矩阵仍需审计。
