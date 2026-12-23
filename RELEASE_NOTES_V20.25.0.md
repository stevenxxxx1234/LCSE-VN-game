# VN Simulator V20.25.0

**版本类型：** P1-B 世界实体身份与权威写入路径审计；战斗规则基础纠偏  
**唯一代码基线：** V20.24.0  
**存档 Schema：** 25（不变）  
**EP cap：** 195,312,500（不变）  
**IndexedDB 媒体版本：** 6（不变）

## 1. P1-B 世界图谱身份

- 新增 `domain/worldGraphRules.ts`。
- 在 `useWorldStore._internal_setCountries` 的权威命令提交前，为旧存档中缺失的 CountryId / CityId / FactionId 生成确定性 ID。
- 同一 ordered legacy graph 使用相同 ID；第一次保存后 ID 被持久化。
- 显示名称重复允许存在，不再使用名称作为实体身份。
- 重复 ID、空名称、非法人口值、超限节点拒绝整个图谱提交，防止同一 ID 意外覆盖两个实体。
- 该修复只处理身份/结构完整性，不会生成虚假空间地图。当前世界仍只有 Country → City → Faction 名录。

## 2. 战斗规则纠偏

- 移除 `CombatRoundPanel` 的物理/能量/精神手动伤害类型选择。
- 当前现有回合入口明确为基础物理攻击；`executeCombatRound` 和 `resolveCombatRound` 不接受伤害类型覆盖。
- 反击也按基础物理攻击；格挡对应当前物理外部伤害减伤。
- `combatService.resolveCharacter` 只接受稳定 CharacterId，不再以姓名兜底，防止重名角色进入错误战斗。
- 新增 `domain/combatAbilityRules.ts`：通过能力分类、子分类、damageMode、元素亲和与 effectProfile 推导 physical / elemental_energy / pure_energy / mental / hybrid / utility / unresolved。
- 精神攻击单独归入 mental，不再要求或错误继承通用 energy damageMode。
- 身法、防御、治疗/支援、控制和探查归为 utility；不会自动造成伤害。
- 元素攻防缺少元素亲和时 unresolved；爆发绝学创作必须显式配置 combatChannel；元素能量绝学必须配置元素亲和。
- 人物能力列表增加战斗通道显示。

**重要范围声明：** 本轮没有完成 P4 全技能战斗。AbilityId 尚未完整接入战斗结算管线；元素相克、元素抗性、精神资源池、技能效果/冷却、混合伤害比例和完整战斗 UI 仍列入 P4。当前战斗界面只显示并执行基础物理回合，不再假装可手动指定伤害类型。

## 3. P1-B 路径审计

- 新增 `P1_WRITE_PATH_REGISTER_V20.25.0.md/json`，把角色、世界图谱、GameClock、NPC 调度、关系、物品/经济、任务/记忆和持久化写入口登记到实际文件/函数。
- P1-B 仍为部分完成。`useCharacterStore` 的低层同步写入需要逐调用点确认均由活动父事务包裹；姓名优先的兼容查找也需要进一步收口。
- P1-C / P1-D / P1-E / P1-F 没有提前宣称完成。

## 4. 地图与战斗长期设计

- 新增 `WORLD_MAP_TERRITORY_DESIGN_V20.25.0.md`：定义背景无关的 MapProfile/MapNode/MapEdge/TerritoryState/Settlement/POI；覆盖现代、修仙/奇幻、星际；设计战略地图、区域面板、局部探索地图和类 CK3 的领地控制/扩张/治理机制。
- 新增 `COMBAT_RULES_DESIGN_V20.25.0.md`：确定能力驱动伤害通道、正式 CombatActionCommand、结算管线、资源/抗性和 P4 验收。
- 地图与完整战斗均为后续阶段设计，不代表本版已经具备可交互地图或 P4 完整战斗。

## 5. 回归验证

本版 `npm test` 全链单次执行通过，包括 V20.24 全部历史测试和新增 V20.25 世界图谱/战斗通道专项测试。最终 ZIP 的 CRC/必需文件检查通过；从最终 ZIP 解压到全新目录后再次完整运行 `npm test`，全链通过。详细结果见 `UPGRADE_BASELINE_V20.25.0.json`。

## 6. 未完成的运行验收

- `npm run typecheck`：当前容器缺少 Vite client 类型/依赖，不能标记通过。
- `npm run build`：当前容器缺少 Vite 可执行文件，不能标记通过。
- 真实浏览器 IndexedDB、跨标签并发、浏览器崩溃/配额耗尽和 Windows 实机 E2E：未验证。
- 未生成 `package-lock.json`，不伪造依赖锁文件。

因此本版是通过完整自动化测试链与源码检查的 Windows 源码安装包，不是已通过真实 Windows 浏览器认证的独立 EXE。

## 7. 后续顺序

P1-B → P1-C → P1-D → P1-E → P1-F → P3 → P4 → P5 → P6 → P2。严格按此顺序推进。
