# 架构实施状态 — V20.30.0

## 基线与方案

从资料库 V20.29.0 最终 ZIP 继续，SHA-256 `797c82d628a3ddb07378d00fecbfe0fca2b2a33a2777f30951be6194b342d4ce`。重新审阅两份原始设计方案、V20.29 基线、P1-A 审计及实际源码。

## 本轮架构落地

- **统一状态预检：** `normalizeEroticStatusCards` 是纯领域规范化逻辑，不依赖 UI、AI 或浏览器。
- **权威键和值约束：** 特殊状态卡 Map key 与 `characterName` 必须一致；欲望值 0–100；计数是非负安全整数；bodyDetails 只有已定义文本键。
- **幂等迁移：** 缺少的旧卡片显示字段按稳定默认补齐；已规范化卡片重复通过不会改变内容。
- **导入/回退一致：** 主 SaveBundle、undo 快照导入、捕获快照、运行时 `applySnapshot` 共用同一校验。
- **导入补偿保障：** 导入前备份必须先通过完整 SaveBundle 验证，保证后续回退不是一份“只有 checksum、不能恢复”的快照。
- **失败关闭：** 不合法卡片或不可靠备份在原子键替换前拒绝；不部分写入、不静默裁剪字段。

## 阶段矩阵

- P1-A：部分完成。V20.28 角色身份/背包装备/跨容器所有权；V20.29 RelationEdge/Goal/Rumor/WorldEvent；V20.30 特殊状态卡语义校验与导入前备份验证。媒体 DB/Blob 迁移、全 Store 导出映射及真实浏览器往返未完成。
- P1-B：部分完成。CharacterId/时钟写入守卫与 CountryId 图谱增量合并已保留；Character.location 稳定引用、全调用点事务来源仍待完成。
- P1-C：待继续；跨 Store 物品/经济原子性尚未闭环。
- P1-D：待继续；关系 SSOT、记忆/事件/任务业务闭环与完整 undo/replay 尚未完成。
- P1-E：待继续；NPC 提案到实际权威行动闭环未完成。
- P1-F：待继续；浏览器多标签、崩溃/配额恢复与持久化压力测试未完成。
- P3/P4/P5/P6/P2 按既定路线图，不提前。

## 验收边界

`npm test` 32 组通过。目标域严格 TypeScript 编译由新增测试脚本执行通过；全项目 typecheck/build 受当前容器缺少 Vite 类型和 CLI 限制。无真实浏览器 IndexedDB 和 Windows E2E 证据。
