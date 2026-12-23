# V20.27.0 架构实施状态

| 领域 | 状态 | V20.27 证据 / 限制 |
|---|---|---|
| GameCommand / 稳定身份 | 部分完成 | 角色 CharacterId 与 Country/City/Faction ID 基础存在；世界增量改为稳定 CountryId 合并 |
| P1-A 旧档迁移 | 部分审计完成 | ECS CharacterId、NPC 个人背包 owner-key 迁移与快照预检已加固；其他 Store/import/export 仍待覆盖 |
| P1-B Character | 部分完成 | CharacterId-first、低层写 guard、GameClock 规则仍在；全部调用点父事务来源尚未完成 |
| P1-B WorldGraph | 部分完成 | 同名异 ID 允许、相同 ID 同内容幂等、相同 ID 异内容和嵌套 ID 冲突拒绝；人物地点稳定引用、移动/归属命令仍待实现 |
| P1-B NPC schedule | 部分完成 | GameClock/NPC cursor 已加固；schedule projection 与角色位置的正式命令闭环未完成 |
| P1-C 物品/经济 | 部分完成 | 既有服务保留；背包、装备、资金、库存、合同跨 Store 原子矩阵未完成 |
| P1-D 关系/事件 | 部分完成 | RelationEdge、事件日志和回合快照基础存在；关系/记忆/目标/任务/历史完整回退未完成 |
| P1-E NPC 行为 | 部分完成 | ActionProposal/Agent/LOD/scheduler 基础存在；候选到正式命令和真实行动未完成 |
| P1-F 持久化 | 部分完成 | IndexedDB、turn snapshot、event journal 基础存在；浏览器多标签/crash/quota/import/export E2E 未验收 |
| P3 | 待开发 | 空间地图、POI、领地 UI、遗迹探索和完整市场未实现 |
| P4 | 部分实现 | 基础物理回合和能力通道存在；AbilityId 完整战斗未完成 |
| P5 | 部分实现 | 岗位/合同/工资基础存在；完整企业经营和招聘流程未完成 |
| P6 | 部分实现 | NPC 目标/记忆/日程基础存在；真实工作、交易、生产和组织行动未完成 |
| P2 | 最后 | 继承生命周期仍按既定顺序最后推进 |

## 结项边界

本版的新增完成项仅为 P1-B 世界图谱增量合并子域。不得将 P1-A 或 P1-B 整体标记为完成；不得把源安装包的 Node 测试通过等同于 Windows 实机运行认证。
