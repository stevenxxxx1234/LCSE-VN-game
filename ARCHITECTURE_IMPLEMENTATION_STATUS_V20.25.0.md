# V20.25.0 架构实施状态

| 领域 | 状态 | 本版证据 |
|---|---|---|
| GameCommand/稳定 ID | 部分完成 | CharacterId、FactionId 已有；新增 Country/City/Faction 旧 ID 补齐与重复 ID 拒绝 |
| 权威角色写入 | 部分完成 | `authoritativeCharacterService`、`characterLifecycle` 和同步 GameCommand；低层 Store 调用点仍需全量审计 |
| 世界图谱写入 | 部分完成 | `useWorldStore._internal_setCountries` 执行图谱 ID 规范化后通过 `commitWorldCommand` |
| GameClock | 部分完成 | `advanceTimeAndWorld` 使用一个 `world.advance` 父事务；内部 setter 需调用点限制和故障注入测试 |
| 关系/双模式 | 部分完成，受保护 | RelationEdge 投影和 V20.24 的 14 个保护文件保持原样 |
| 物品/经济/合同 | 部分完成 | 有多个交易服务；跨 Store 原子性矩阵仍属于 P1-C |
| NPC 调度/行动 | 部分完成 | scheduler/LOD/目标/记忆基础存在；真实工作/交易/生产未完成 |
| 持久化恢复 | 部分完成 | TurnSnapshot、DomainEventJournal、IndexedDB 媒体恢复存在；真实多标签/崩溃/配额 E2E 未通过 |
| P3 地图/遗迹/市场 | 未完整开发 | 本版仅提交地图领域设计，不宣称有可用地图 |
| P4 战斗 | 部分实现 | 基础物理回合可运行；AbilityId 驱动战斗未完整接入 |

## 本版关键纠正

- 移除战斗 UI 的 DamageType 手动选择；当前回合固定为基础物理攻击。
- 新增 ability combat channel 推导，分离物理、元素能量、纯能量、精神、混合、utility、unresolved。
- 元素攻击缺少元素亲和、爆发秘术缺少显式通道时 fail-closed。
- 角色战斗参与者只按 CharacterId 查找。
- 世界 Country/City/Faction 缺失 ID 由确定性路径生成；重复 ID 拒绝写入。

## 本版未通过/未执行

当前容器无项目依赖，Vite build 与完整 typecheck 不能作为通过结果；真实浏览器 IndexedDB、多标签并发和 Windows 实机 E2E 尚未验证。完整 npm 测试与独立解压回归结果见 UPGRADE_BASELINE_V20.25.0.json。
