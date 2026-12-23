# VN Simulator 两份方案交叉审阅后的阶段优化总表 — V20.26.0

**唯一代码基线：** VN Simulator V20.25.0。  
**设计依据：** 《动态世界游戏系统架构设计方案》《游戏内容完整优化表》，辅以《框架》。  
**顺序冻结：** P1-B → P1-C → P1-D → P1-E → P1-F → P3 → P4 → P5 → P6 → P2。P1-A 本轮继续完成旧档迁移审计，不改变大顺序。

## 本轮阶段判定

| 阶段 | 本轮状态 | 已落实 | 仍欠缺 |
|---|---|---|---|
| P1-A 组织身份/旧档迁移 | 部分旧档子域已审计 | ECS 确定性 CharacterId、NPC personal inventory owner-key 迁移、冲突 fail-closed、主角背包隔离、snapshot preflight | 所有 store/import/export 旧档迁移仍需全覆盖 |
| P1-B 角色与世界 | 部分推进 | CharacterStore 低层写 guard、按 ID upsert、CharacterId-first 编辑、AI 更新版本复核、GameClock 内部 setter guard、NPC cursor 单调前进 | 所有 callsite transaction provenance、全角色/世界字段写入口清单、浏览器并发验证 |
| P1-C 物品与经济 | 未提前开发 | 保留已有 item/economy services | 背包、装备、资金、库存、合同跨 Store 原子事务矩阵 |
| P1-D 关系与事件 | 未提前开发 | 保留现有 RelationEdge 与回合快照基础 | 关系、记忆、目标、任务、事件、故事历史统一回退/重放 |
| P1-E NPC 行为 | 未提前开发 | 保留 ActionProposal/NPC LOD/scheduler 基础 | ActionProposal→校验→GameCommand→DomainEvent→提交全闭环 |
| P1-F 持久化 | 未提前开发 | 保留 turn snapshot、event journal、media recovery | crash、多标签、配额、导入恢复和迁移故障注入 |
| P3 地图/遗迹/市场 | 待开发 | V20.25 已有跨背景地图/领地设计 | 空间地图、POI、局部探索地图、遗迹探索、典籍市场和专业服务 UI |
| P4 确定性战斗 | 部分基础 | 基础物理回合、能力通道分类与纠偏 | AbilityId 驱动技能执行、资源、克制、状态、日志、奖励、撤退、恢复 |
| P5 企业经济招聘 | 部分基础 | 既有岗位、合同、薪资、资产/交易模型 | 生产/库存/现金流、简历、筛选、面试、Offer、股票撮合 |
| P6 NPC 自主行动 | 部分基础 | 目标/记忆/schedule/LOD | NPC 真正工作、交易、生产、市场、组织/外交行动 |
| P2 继承生命周期 | 最后 | rules/service 基础存在 | 死亡、继承资格、遗产/债务、股权与组织位置完整结算 |

## 本轮修复顺序与技术决策

1. 先从 V20.25 的 P1 write-path register 回看 Character/ECS/Clock 的实际读写实现。
2. 旧 ECS 缺 ID 继续采用既有 deterministic derivation，恢复预检与正式 hydrate 使用同一输入。
3. 旧 NPC 背包姓名键仅在唯一角色姓名映射下迁移到 CharacterId；不合并容器、不推断主人。
4. 主角背包只能在全局 inventory store；NPC personal inventory store 如果出现 protagonist owner 直接拒绝。
5. 回合快照恢复先预检 ECS ID、protagonist 引用、NPC bag owner migration 和所有 ItemInstance ownership，预检通过后才能替换 live stores。
6. 所有 CharacterStore 低层同步写入要求父事务；独立 UI 修改使用 CharacterId-first authoritative service；name 仅作唯一兼容入口。
7. GameClock 只能经 `world.advance`、明确的 `world.initialize` 在父事务内推进/初始化；lastNpcUpdate 游标单调前进。

## 下一轮唯一重点

继续 P1-B：把角色低层写入的所有实际调用点按“上层函数→父事务 ID→command→Store 投影”逐项审计，收紧 world/country/city/faction/position/age/status 关联写入；然后才转 P1-C 的物品与经济跨 Store 事务矩阵。

不得因为本轮已有稳定 ID、Guard 或新增测试，就将 P1-B 整体标为完成。P1-F 的多标签/崩溃/配额和真实浏览器验收仍是 P1 总体结项门槛。
