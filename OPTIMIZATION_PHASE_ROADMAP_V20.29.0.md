# VN Simulator 阶段优化路线图 — V20.29.0

唯一代码基线：V20.28.0 ZIP，SHA-256 `3015e6c43c9e5ff5bfb9e2ab7bc9015c2817ca04549524dadf8af8ee4a531b28`。

严格顺序：**P1-A → P1-B → P1-C → P1-D → P1-E → P1-F → P3 → P4 → P5 → P6 → P2**。

| 阶段 | V20.29 判断 | 本轮结果/剩余范围 |
|---|---|---|
| P1-A 组织身份与旧档迁移 | 部分完成 | 已有 CharacterId/背包所有权主档与快照预检；V20.29 增加 RelationEdge、Goal/Rumor、WorldEvent 深层预检。仍缺 erotic status、媒体存储、其他遗漏 Store 迁移矩阵、真实浏览器往返/恢复测试 |
| P1-B 角色与世界 | 部分完成 | 保留 CountryId 图谱增量合并；Character.location 稳定 CountryId/CityId、位置归属命令、写入路径事务来源仍缺 |
| P1-C 物品与经济 | 待继续 | 背包/装备/钱包/库存/合同/账本跨 Store 原子提交、守恒、幂等和补偿注入 |
| P1-D 关系与事件 | 待继续 | V20.29 仅完成关系/目标/世界事件存档语义校验；RelationEdge SSOT、角色 projection、记忆/任务/事件 undo/replay 一致性仍未结项 |
| P1-E NPC 行为 | 待继续 | Proposal→验证→GameCommand→DomainEvent→提交链及真实工作/交易/组织行动 |
| P1-F 持久化 | 待继续 | 浏览器 IndexedDB 多标签、崩溃/配额恢复、迁移回滚、导入补偿压力测试 |
| P3 地图/遗迹/市场 | 待开发 | 空间地图/POI/领地、遗迹探索与市场系统 |
| P4 AbilityId 战斗 | 部分实现 | 完整确定性 AbilityId 执行、资源、克制、效果、掉落/撤退/恢复 |
| P5 企业经济/完整招聘 | 部分实现 | 企业生产与现金流、简历/面试/Offer、股票撮合 |
| P6 NPC 自主行动 | 部分实现 | NPC 工作、交易、生产、市场及组织行动闭环 |
| P2 继承生命周期 | 最后 | 死亡、资格、遗产/债务、股权和组织继承 |

## 下一轮

继续 P1-A：盘点所有 IndexedDB 持久化键与 SaveBundle allowlist 的完整映射，重点审计成人状态卡、媒体记录/Blob（确认是否应该随 SaveBundle 排除或采用独立迁移/恢复包），并做真实浏览器导入→重载→导出→再次导入 round-trip 与失败写入补偿测试。P1-A 有明确检查清单后再进入 P1-B 未完成项；不得提前开始 P1-C。
