# 动态世界游戏系统架构路线图 — V20.32.0

## 实施顺序

A0 架构接口冻结 → A1 游戏内核独立化 → A2 确定性数值引擎 → A3 LCSE 适配层 → A4 AI Semantic Engine → A5 动态 NPC 与记忆 → A6 动态世界模拟 → A7 事务/持久化/恢复 → A8 Unreal 客户端。

本项目仍以既有 React/TypeScript 工程持续演进；本版不推倒重写、不把 AI 当权威状态，也不宣称 LCSE 或 Unreal 3D 已集成。

## V20.32.0 增量

- 身份注册/查找与政策约束进入 Character Domain / CharacterStore 写入层。
- Character ID 和规范化姓名索引在 ECS/Store/Import Preflight 间一致。
- NPC 关系候选和 AI affinity patch 先经过政策过滤，再由权威服务提交。
- 禁止死亡作为人物政策，不仅是显示层勾选；寿命推进和最终角色状态写入均执行约束。
- 全维删除将身份移除与跨域引用清理纳入既有 authoritative mutation / media journal 边界。

## 尚未达到的架构验收

- Game Kernel 尚未完全脱离 React/Zustand；
- world/scheduler 多域 parent transaction 未整体审计；
- 统一 ActionProposal 尚未覆盖所有 NPC/场景动作；
- 浏览器持久化长期压力、并发、恢复验证待完成；
- LCSE Middleware 与 Unreal 3D 客户端未在本版集成。
