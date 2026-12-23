# 架构实施状态 — V20.29.0

## 基线与方案

从 V20.28.0 最终 ZIP 继续（SHA-256 `3015e6c43c9e5ff5bfb9e2ab7bc9015c2817ca04549524dadf8af8ee4a531b28`）；重新核对《动态世界游戏系统架构设计方案》和《游戏内容完整优化表》。

## 架构落地

- **稳定身份和唯一权威事实：** 关系边的端点/键/ID 检查一致性；目标/传闻具备唯一迁移 ID；世界事件具备唯一 ID。
- **确定性规则：** 旧关系方向排序时显式交换双向好感；trackedGoalId 必须指向唯一目标；世界事件状态和回合数由程序验证。
- **持久化入口统一：** SaveBundle canonicalize 与历史快照使用同一 graph normalizer。
- **回退前置验证：** 真实运行时 `applySnapshot` 在 ECS/Store 变更前验证关系/日志/事件；无效数据不会只恢复部分世界。
- **兼容与失败关闭：** 旧缺失 ID 按确定性规则迁移；身份/指针/边键歧义拒绝，避免静默合并。

## 阶段矩阵

- P1-A：部分完成。V20.28 角色 ID/背包/装备跨容器预检；V20.29 RelationEdge、Goal/Rumor、WorldEvent 主档/快照/回退预检。媒体/成人状态与完整浏览器迁移测试待做。
- P1-B：部分完成。CharacterId/时钟写入守卫、CountryId 图谱 merge/replay；Character.location 稳定引用和调用点事务来源仍待完成。
- P1-C：待继续；跨 Store 物品/经济原子性尚未闭环。
- P1-D：待继续；关系唯一事实、记忆/事件/任务完整 undo/replay 尚未结项。
- P1-E：待继续；NPC 提案到真实世界行动闭环尚未完成。
- P1-F：待继续；浏览器多标签/崩溃/配额/恢复压力测试缺失。
- P3/P4/P5/P6/P2 依路线图执行，不提前。

## 验收边界

Node 自动化测试 31 组通过；TypeScript/TSX 语法扫描 153 文件零诊断；async context 扫描 153 文件零违规。完整项目 typecheck/build 受容器缺少 Vite 类型/可执行文件限制，未取得通过证据。无真实浏览器 IndexedDB 和 Windows E2E 证据。
