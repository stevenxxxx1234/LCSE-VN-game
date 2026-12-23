# 架构实施状态 — V20.28.0

## 依据

从 V20.27.0 原始安装 ZIP（`2603dafd76353dd37a11aa5ec3ed7dafb60ff58c09709832d9be0f2f74b7be2d`）继续；重新审阅两份原始方案和当前源代码。

## 架构原则映射

- **稳定身份 / 单一权威状态：** 导入前将旧 ECS 行 ID、主角 pointer 和 NPC bag owner 一起映射到同一 CharacterId 命名空间。
- **确定性 Game Domain：** 身份规则和物品唯一所有权由本地领域代码裁定，不由 AI/故事文本决定。
- **正式持久化入口：** SaveBundle canonicalize 统一预检；import 和 backup restore 复用校验入口。
- **事务完整性：** 任意一条跨 Store 不一致导致整包拒绝，且 `idbWriteManyAtomic` 在预检之后才可调用。
- **历史一致性：** 每条 undo snapshot 与当前主存档采用相同角色身份和物品所有权约束。

## 当前实现程度

- P1-A：部分完成；V20.28 完成 SaveBundle 主档/undo snapshot identity + item ownership preflight 子域。其他 Store 迁移与真实浏览器测试仍缺。
- P1-B：部分完成；包含 CharacterId/clock 写入守卫及 CountryId world graph merge；角色地点稳定引用和全调用点事务来源仍缺。
- P1-C：待继续；跨 Store inventory/equipment/wallet/stock/contract/ledger 原子性尚未闭环。
- P1-D：待继续；RelationEdge/事件存在基础，不代表全历史 undo/replay 已结项。
- P1-E：待继续；proposal/LOD/scheduler 基础尚未完成实际工作/交易行动闭环。
- P1-F：待继续；snapshot/journal/recovery/save bundle 基础不等于浏览器故障恢复全验证。
- P3/P4/P5/P6/P2 按路线图执行，不提前。

## 验收边界

Node 端 30 组自动化回归通过。容器当前缺少 `vite/client` 类型和 Vite 可执行文件，故全工程 typecheck/build 未获通过证据。未运行真实浏览器 IndexedDB、多标签、崩溃/配额注入与 Windows 实机 E2E。
