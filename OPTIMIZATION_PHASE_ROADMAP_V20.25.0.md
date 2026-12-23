# VN Simulator 两份方案交叉审阅后的阶段优化顺序 — V20.25.0

基线：V20.24.0。两份原始设计文件分别为《动态世界游戏系统架构设计方案.docx》和《游戏内容完整优化表.docx》。补充参考《框架.docx》。

## 总体优先级（严格固定）

1. P1 权威写入、事务与恢复：先完成 P1-B → P1-C → P1-D → P1-E → P1-F；P1-A 组织身份基础已在 V20.24 建立，本轮继续保持。
2. P3 遗迹探索/空间地图、典籍市场、专业服务市场。
3. P4 技能驱动的确定性回合战斗。
4. P5 企业生产、库存、现金流、完整招聘与面试、股票撮合。
5. P6 NPC 实际工作、交易、生产和组织行动。
6. P2 继承生命周期最后处理。

## 本轮 V20.25.0 实际推进

### P1-B — 角色与世界正式写入路径登记（部分完成）

已完成：
- 新增 `P1_WRITE_PATH_REGISTER_V20.25.0.md/json`，将 Character、WorldGraph、GameClock、NPC Scheduler、关系、物品、经济、任务和持久化写入口按文件/函数登记。
- 新增 `domain/worldGraphRules.ts`，在国家/城市/势力图谱写入前为 legacy 缺失 ID 生成确定性 ID；对重复 ID、空实体名、非法人口和过量图谱 fail-closed；相同显示名称允许共存。
- `useWorldStore._internal_setCountries` 在权威命令提交前运行统一图谱身份规范化；所有国家/城市/势力关联以 ID 为准，不按名称自动合并。
- 战斗参与者只按 CharacterId 解析，移除姓名兜底，避免重名 NPC 进入错误战斗。

仍未完成：
- `useCharacterStore` 的 `_internal_*` 低层同步写入仍依赖调用方活动父事务；需要全仓扫描每个调用点并限制直接 UI/AI 使用。
- `authoritativeCharacterService` 仍存在姓名优先的兼容查找；下一步需把稳定 CharacterId 提升为标准参数并只允许唯一姓名兼容路径。
- `_advanceTime`、`_setLastNpcUpdate` 是 Store 内部同步写入；正式 `advanceTimeAndWorld` 已用一个 `world.advance` 父事务包裹，但需验证所有调用点和故障补偿。
- 真实跨标签并发及浏览器崩溃尚未做。

### P1-B 战斗基础纠偏（不是 P4 完成）

已完成：
- 当前通用回合入口明确为基础物理攻击，移除 UI 的 DamageType 手动选择；即使旧请求附带 mental/energy 字段，基础回合也只按物理攻击结算。
- 新增 `domain/combatAbilityRules.ts`，按 AbilityCategory/SubCategory、damageMode、elementalAffinity、effectProfile 推导物理、元素能量、纯能量、精神、混合、utility 或 unresolved。
- 精神攻防从旧通用 energy damageMode 规则中分离；身法/防御/治疗/支援/控制等属于 utility，不自动造成伤害。
- 元素攻击没有元素亲和时 unresolved；秘术爆发绝招在创作时必须显式配置 combatChannel；元素能量绝学必须选择元素。
- 人物技能列表显示由能力定义推导的通道。

限制：这只是把错误的“手动选择伤害类型”纠正为能力通道基础规则；尚未把 AbilityId 接入完整战斗回合、结算装备技能倍率、元素相克、精神资源池和技能效果。因此 P4 仍是部分实现，不得宣称完整战斗已经完成。

## P1-B 至 P1-F 具体任务

| 子阶段 | 当前状态 | 已有基础 | 下一步真实工作 | 结项标准 |
|---|---|---|---|---|
| P1-A 组织身份 | 基础已完成 | V20.24 组织身份主键、成员投影、领袖/掌控人/员工身份与编辑器 | 旧存档迁移、跨世界身份、同名/多组织测试 | 角色/组织身份均由稳定 ID 关联，无双数据源冲突 |
| P1-B 角色与世界 | 部分完成 | CharacterId、GameCommand、FactionId 图谱写入、GameClock 外层事务、NPC 调度 | 低层角色 Store 入口调用点清单；统一角色服务；国家/城市/势力图谱 ID 校验；时钟/日程权威写路径收口 | 所有角色/世界/时间写入都可追踪，AI/UI 无绕过路径；旧档 ID 迁移稳定 |
| P1-C 物品与经济 | 部分完成 | itemOwnership、equipmentRules、itemTransaction、assetTrading、salary/ledger、典籍/服务购买 | 背包/装备/技能学习/消耗品/资金/库存/资产/合同跨 Store 事务矩阵；所有写入口串入单父事务 | 不丢物、不复制、资金守恒；账本/库存/人物属性/合同同进退；重试幂等 |
| P1-D 关系与事件 | 部分完成 | RelationEdge 投影、关系同步、故事历史、任务/记忆模块 | legacy Character.affinities 对账；关系/故事/任务/事件/记忆统一 DomainEvent；回合撤销恢复所有关联状态 | 回退后人物、关系、资金、物品、任务、历史与时间完全一致 |
| P1-E NPC 行为 | 部分完成 | npcAgentRules、goals/memories、worldScheduler、schedule 与 LOD | NPC ActionProposal、执行前世界版本检查、Kernel 正式命令、NPC 交易/工作/组织写入；AI 重试去重 | NPC 自主行动改变真实世界且经程序规则验证、日志可追踪、可回滚 |
| P1-F 持久化恢复 | 部分完成 | IndexedDB、DomainEventJournal、TurnSnapshot、媒体恢复、SaveBundle | 全 Store 存档清单；导入迁移备份；浏览器崩溃；多标签互斥；配额耗尽；IDB 版本升级阻塞；恢复后重放 | 长时间游戏、异常关闭、重试、多标签、迁移均不破坏状态；完整浏览器 E2E |

## P3 — 空间地图、遗迹、典籍市场、专业服务

V20.25.0 新增 `WORLD_MAP_TERRITORY_DESIGN_V20.25.0.md` 作为正式设计基准；没有提前宣称实现地图。

P3 推荐执行：
1. MapProfile/MapNode/MapEdge/TerritoryState 通用数据模型与生成验证；
2. 2D 战略地图 + 区域详情面板 + 局部探索地图；
3. 遗迹 POI 和探索地图/房间/通道/危险/发现/撤离闭环；
4. 典籍市场/专业服务入口绑定具体城市/设施 POI；
5. 控制领地、建立据点、组织扩张与地方治理的首批策略规则。

## P4 — 技能驱动的完整确定性战斗

本轮新增 `COMBAT_RULES_DESIGN_V20.25.0.md`。后续 P4 需要 AbilityId 驱动行动、技能费用/冷却/资格、防御/闪避/身法/元素克制/精神防御、战斗状态、奖励、完整日志、撤退及回合恢复。地图/遗迹完成后再按顺序投入完整 P4。

## P5 / P6 / P2

- P5：企业生产、库存、现金流、利润、合同、人事档案、简历、筛选、面试、Offer、接受/拒绝、排班、晋升、股份和股票撮合。
- P6：NPC 实际工作、交易、生产、市场、组织策略、外交和群体协作；所有动作先成为合法 ActionProposal，再由 Kernel 执行。
- P2：继承资格、遗产清算、债务、资产、股份、职位和继承后的新生命周期最后处理。

## 发布门禁

测试通过不等同于完整游戏实机运行。每一版都必须分别报告自动化测试、完整 TypeScript 类型检查、Vite 生产构建、浏览器 IndexedDB/多标签 E2E 和 Windows 实机结果。没有执行或受环境阻塞的项目不得标记为通过。
