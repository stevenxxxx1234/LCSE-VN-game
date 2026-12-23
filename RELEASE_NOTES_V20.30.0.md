# VN Simulator V20.30.0 发布说明

## 基线

- 基线版本：20.29.0
- 基线 ZIP：`VN-Simulator-V20.29.0-Windows-Source-Install.zip`
- 基线 SHA-256：`797c82d628a3ddb07378d00fecbfe0fca2b2a33a2777f30951be6194b342d4ce`
- 设计蓝图：`动态世界游戏系统架构设计方案.docx`、`游戏内容完整优化表.docx`
- 保持不变：Save Schema 25、SaveBundle format 2、media DB schema 6、EP cap 195,312,500。

## 完成内容

### 1. 特殊状态卡深层预检

新增 `normalizeEroticStatusCards`。它验证卡片 Map 键与 `characterName`、文本字段长度、bodyDetails 七项字段、desireValue 0–100、统计计数非负安全整数。对旧版缺失字段给出与 `createEmptyEroticCard` 一致的默认值；不明字段与语义冲突失败关闭；特殊姓名键 `__proto__` 不会因普通对象原型行为丢失。

### 2. 主存档/undo/运行时回退统一

- SaveBundle 主存档导入/导出 canonicalize 路径使用特殊状态卡规范化器。
- 导入 undo snapshots 时逐条规范化卡片。
- `turnTransaction.captureSnapshot` 在快照持久化前验证并规范化。
- `turnTransaction.applySnapshot` 在 ECS/Store 写入前验证，并用规范化后的 cards 恢复状态。

### 3. 先验证导入前备份，再覆盖当前存档

`createPreImportBackup` 先用 `validateSaveBundle(..., { allowEmpty: true })` 验证自动回退镜像自身是否可恢复。若原有存档不能形成可恢复备份，`importFullSave` 会终止，不进入当前 Store 键的原子替换。

## 测试

- V20.29 原有 31 组历史测试全部保留。
- 新增 `test:v230-p1a-erotic-status-preflight`，新增两个测试脚本。
- `npm test`：32 组通过；新用例及来源守卫全部通过。
- TypeScript/TSX 语法扫描、异步上下文扫描见验收日志。

## 阶段判断

P1-A 仍为部分完成。本轮只完成特殊状态卡 JSON 语义校验和导入前备份的可恢复性检查。媒体 Blob 仍按既有 SaveBundle 契约排除；跨设备媒体包、完整 Store 映射、浏览器 IndexedDB 往返和故障注入未完成。P1-B 与后续阶段保持原定顺序。

## 验证限制

当前容器缺少 `vite/client` 类型和 Vite CLI，完整项目 typecheck/build 未通过/未能执行。没有真实浏览器 IndexedDB、多标签/崩溃/配额和 Windows E2E 认证。本产物是 Windows 源码安装包，不是独立 EXE。
