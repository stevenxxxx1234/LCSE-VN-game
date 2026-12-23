# 技术架构路线图 — V20.28.0

1. **P1-A 收口**：覆盖全部 SaveBundle stores 的旧版本字段迁移、数据血缘、导入/导出 round-trip；浏览器真实 IndexedDB 测试覆盖导入失败不污染、备份恢复、崩溃/配额异常。当前 V20.28 只完成角色身份与物品所有权图谱子域。
2. **P1-B 角色与世界**：`Character.location` 引用 CountryId/CityId；明确世界移动/势力归属/GameClock/NPC schedule 所有写入的 GameCommand、expectedVersion、父事务、DomainEvent；验证全调用点。
3. **P1-C 交易核心**：统一 Inventory/Equipment/Wallet/Asset/Stock/Contract/Ledger 命令，守恒、幂等、并发冲突、失败补偿注入。
4. **P1-D 关系与事件**：RelationEdge 单一权威，memory/goal/task/rumor/event/history 由命令和事件投影，具备 undo/replay。
5. **P1-E NPC**：ActionProposal 验证→GameCommand→DomainEvent→commit；NPC work/trade/organization action 与世界时间真实闭环。
6. **P1-F Persistence**：多标签并发、崩溃恢复、quota、import rollback、snapshot retention、长期 stress。
7. **P3/P4/P5/P6**：地图/遗迹/市场，再完善 AbilityId 战斗、企业经济/招聘和 NPC 自主组织行为。
8. **P2 最后**：死亡/继承/资格/遗产/债务/股权/组织职位完整结算。

A0/A1/A2/A3/A4/A5/A6/A7/A8 架构方向仍以原始总体蓝图为依据；本轮未声称已完成 LCSE 适配、AI semantic engine 全接入或 Unreal 3D 客户端。
