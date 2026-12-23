# VN Simulator 阶段优化总表 — V20.27.0

**唯一代码基线：** 资料库 `VN-Simulator-V20.26.0-Windows-Source-Install.zip`，SHA-256 `3e5f0e58d249f00c184f41325e1abca04787065006e813ca09ca3e740e442e5b`。

**设计依据：** 《动态世界游戏系统架构设计方案》《游戏内容完整优化表》。执行顺序维持 P1-A → P1-B → P1-C → P1-D → P1-E → P1-F → P3 → P4 → P5 → P6 → P2；不提前跳阶段。

## 阶段状态

| 阶段 | 状态 | 本轮结果 | 仍需完成 |
|---|---|---|---|
| P1-A 组织身份/旧档迁移 | 部分完成 | V20.26 已加固角色 ECS/个人背包旧档迁移 | 其他 Store、关系、任务、媒体及 import/export 迁移覆盖 |
| P1-B 角色与世界 | 部分完成 | V20.27 修复世界增量按名称去重；稳定 ID 合并、幂等重放、冲突整批拒绝 | Character.location 稳定引用、完整调用点父事务来源、世界移动/归属命令、NPC 位置/日程领域闭环 |
| P1-C 物品与经济 | 待继续 | 不提前扩展 | 跨 Store 背包/装备/余额/库存/合同/账本原子事务与补偿矩阵 |
| P1-D 关系与事件 | 待继续 | 不提前扩展 | RelationEdge SSOT、关系/记忆/目标/任务/事件/历史 rollback/replay |
| P1-E NPC 行为 | 待继续 | 保留已有 Proposal/LOD/Scheduler 基础 | Proposal→校验→GameCommand→DomainEvent→提交；真实工作/交易/组织行动 |
| P1-F 持久化 | 待继续 | 保留已有 snapshot/journal/recovery | 浏览器多标签、崩溃、配额、导入失败和长周期压力注入 |
| P3 地图/遗迹/市场 | 待开发 | 无新增实现 | 空间地图/POI/领地 UI、遗迹探索、典籍与专业服务市场 |
| P4 AbilityId 战斗 | 部分实现 | 保留既有基础 | AbilityId 驱动执行、资源、克制、状态、日志、掉落、撤退与恢复 |
| P5 企业经济/招聘 | 部分实现 | 保留既有基础 | 企业生产/库存/现金流、简历、筛选、面试、Offer 和股票撮合 |
| P6 NPC 自主行动 | 部分实现 | 保留既有目标/记忆/日程 | 真实工作、交易、生产、市场和组织/外交行动 |
| P2 继承生命周期 | 最后 | 不提前 | 死亡、资格、遗产/债务、股权和组织位置完整结算 |

## 本轮具体决策

1. 显示名称不得作为世界实体的权威身份键。
2. 同一 CountryId + 相同结构 = 重放；同一 CountryId + 不同结构 = 拒绝；不同 CountryId = 可作为独立实体，即使显示名相同。
3. 所有层级 ID 在进入 Store 前统一规范化并检查唯一性；任一冲突使整批失败。
4. 正式提交继续经现有 `world.countries.set` GameCommand 和 parent snapshot；不使用 Store 直写捷径。
5. 无根 ID 且结构完全相同的旧式候选按重放处理；想创建完全相同的独立实体必须提供显式 ID。

## 下一轮重点

继续 P1-B：先做 `Character.location` 稳定 CountryId/CityId 引用的兼容迁移设计，并审计角色位置、世界移动/归属和 scheduler 的所有写入口；然后再进入 P1-C。P1-A 其他 Store/import/export 迁移审计仍需完成，但不得改变冻结的总阶段次序。
