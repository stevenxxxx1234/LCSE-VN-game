# 跨背景空间地图与领地策略系统设计（V20.25.0）

## 1. 现状与目标

V20.24.0 的地图数据是 `Country → City → Faction`，角色 `Location` 只有 countryName/cityName。它是世界名录/组织树，不是空间地图：没有坐标、边界几何、相邻关系、交通边、领地控制状态、地标/POI 或可视化探索图。V20.25.0 没有假装已经存在地图，只在 P1-B 稳定国家/城市/势力 ID；真正空间地图作为 P3 的第一项基础能力设计。

目标不是只做一张背景图片，而是：

- 战略层：可观察世界版图、国家/政权/企业/宗门的控制范围、领地边界、交通网络与势力扩张。
- 区域层：进入城市/星球/宗门辖区，查看资源、产业、机构、人口、设施、市场和遗迹。
- 探索层：进入遗迹/地牢/设施/星舰/实验区等局部地图，支持路线、房间、遭遇、发现与撤离。
- 地图层级和玩法适配现代、修仙/奇幻、星际及作者自定义背景。

## 2. 建议的地图数据结构

不把地图结构写死为 Country/City，也不强制使用地球经纬度：

```text
WorldMap
 ├─ MapProfile (modern / cultivation / fantasy / sci-fi / custom)
 ├─ MapRegion
 │   ├─ Territory / Province / Sector / Realm
 │   ├─ Settlement / System / City / Colony / Station
 │   └─ PointOfInterest (ruin, market, academy, company, port, dungeon...)
 └─ MapEdge (road, rail, sea_route, flight_route, jump_lane, portal, tunnel...)
```

建议实体：

- `WorldMap`: mapId、worldId、profileId、seed、mapVersion、rootNodeId、规则版本。
- `MapNode`: nodeId、parentId、nodeType、label、geometry/centroid、area/scale、environment、resourceProfile、population/capacity。
- `MapEdge`: edgeId、fromNodeId、toNodeId、edgeType、distance、travelHours、risk、capacity、enabled、requirements。
- `Settlement`: settlementId、mapNodeId、population、infrastructure、development、tradeAccess、security。
- `TerritoryState`: nodeId、legalOwnerFactionId、controllerFactionId、sovereignFactionId、occupationStatus、claims、taxPolicy、localGovernorCharacterId。
- `FactionReach`: factionId、administratedNodeIds、influenceNodeIds、supplyReach、outposts。
- `MapDiscovery`: characterId、worldId、nodeId、discoveredAtHours、visibilityLevel、sourceEventId。

重要区分：法理所有权、实际控制、主权、占领、影响力是不同字段。公司拥有一座工厂不代表拥有城市主权；宗门占据一块山脉不代表同一块土地的所有权与影响力自动相同。

## 3. 跨世界背景适配

| 背景 | 战略层级 | 区域层级 | 探索/活动节点 |
|---|---|---|---|
| 现代 | 世界/洲/国家/州省/市 | 城区/产业园/交通枢纽/乡镇 | 公司园区、研究所、商场、地下设施、遗址、港口 |
| 修仙/奇幻 | 大陆/诸界/王朝/宗门势力范围 | 州域/郡城/山脉/灵脉区/宗门辖区 | 洞府、秘境、遗迹、矿脉、城镇、传送阵 |
| 星际 | 星系/星域/联盟/帝国 | 恒星系/行星/殖民地/空间站 | 行星表面、舰站、矿带、跃迁点、废弃舰船、空间遗迹 |
| 自定义 | 作者声明的任意层级 | profile 定义的节点类型 | profile 声明的地点模板 |

层级名称来自 MapProfile 的节点类型，而不是逻辑本身。底层只处理 Node、Edge、TerritoryState、Settlement 和 POI。

## 4. CK3 式领地策略玩法（但不绑定中世纪）

可以实现类似 CK3 的“地图领地—统治者—附属关系—扩张—治理”循环：

1. 玩家或 NPC 首先拥有一个据点/企业/宗门/殖民站，绑定自己的 CharacterId 和 FactionId。
2. 建立统治结构：领袖、摄政/代理人、地方主管、军事/安全负责人、税务/资源管理岗位。
3. 通过外交、联盟、投资收购、合法宣称、殖民、战争、企业并购、宗门兼并等途径扩张控制范围。
4. 每个领地有资源、人口、产业、交通价值、稳定度、忠诚/支持度、治安/防卫、开发度、税收/维护成本。
5. 控制范围扩大后出现治理成本：行政容量、补给范围、交通、地方不满、叛乱/罢工/独立倾向、派系压力。
6. 组织可建立下级单位/附属组织/子公司/分部/宗门分支，领地控制与组织从属分别记录。
7. 地图颜色/边界只投影权威 TerritoryState，不由叙事文本直接改色。

背景化扩张方式：现代可为并购、采购、租赁、政治控制、基础设施经营；修仙可为领地宣称、宗门兼并、灵脉控制；星际可为殖民、驻军、航道封锁、资源站控制。

P2 继承保持最后：P3/P5/P6 阶段可以记录统治职位和继任候选，但不提前交付完整死亡/遗产继承流程。

## 5. 地图视觉与交互建议

采用“战略地图 + 区域面板 + 局部探索地图”三层，而不是单一无限滚轮大地图：

- 战略地图：2D SVG/Canvas 绘制的区域多边形、国家/势力颜色、边界、交通线、城市/星系节点、控制权和信息图层。支持缩放、拖动、图例、图层开关。
- 区域面板：点击城市/星球/宗门辖区后展示人口、资源、产业、市场、驻军/安全、主管、所属组织、贸易入口和可探索 POI。
- 局部探索地图：遗迹内部采用房间/节点/通道图或网格地图，显示已探索区域、门锁、危险、战利品标记、撤离入口。
- 地图风格由 MapProfile 控制：现代使用道路/建筑区块/交通网；修仙使用山脉/河流/灵脉/宗门领地；星际使用星系图、轨道节点和跃迁航线。
- V1 先使用本地确定性生成的 2D 多边形/节点图，离线可运行，不依赖外部地图服务或在线 GIS。以后可将地图表现层替换为更精细的图形引擎，而不修改领域实体。

## 6. 地图生成与一致性

AI 可以根据世界背景提出地图草案：区域名字、地形描述、资源候选、城市/设施、交通连接和 POI。程序必须：

- 验证全部 nodeId/edgeId 唯一，parentId 存在且无循环；
- 验证边两端存在，距离/旅行时间/容量为有限非负值；
- 验证领地控制/所有权引用的 FactionId 存在；
- 验证 POI 所属地图节点存在；
- 验证人口、资源、基础设施和维护成本合法；
- 使用 worldSeed 保证同一个地图版本可重建；
- 新地图草案失败时不清除旧地图；
- 改动边界/道路时更新交通路线缓存和相关旅程版本。

## 7. 与现有系统的接入顺序

P1-B 只先完成当前 Country/City/Faction 的稳定 ID 和权威写入登记；不在 P1 中偷跑完整地图。

P3 建议顺序：

- P3-0：MapProfile/MapNode/MapEdge/TerritoryState 的兼容领域模型及生成/校验；
- P3-1：战略地图 UI + 区域详情面板；
- P3-2：遗迹 POI 与探索局部地图；探索记录、消耗、发现和撤离；
- P3-3：典籍市场/服务市场挂接到城市/设施 POI；
- P3-4：首次领地扩张/据点建立/组织势力范围投影；
- P3-5：NPC/势力在地图上行动、交通、贸易和冲突事件（需要 P6 完成后扩展）。

## 8. 验收标准

- 现代、奇幻/修仙、星际三个 MapProfile 都能从同一领域模型构建地图。
- 世界同一个 seed + profile + version 生成同一地图。
- 所有 POI 可被遗迹、市场、服务、城市/公司设施复用。
- 地图所有权/控制权与 Character/Faction ID 一致，无按名字猜测归属。
- 地图旅行成本影响 GameClock，并由权威时间推进；旅途中事件可被世界模拟处理。
- 领地扩张、控制权变化、外交、税费和资源变动写入 DomainEvent 与账本。
- 角色/组织删除或迁移不能留下 dangling node/faction references。
- 无外部网络时可运行。
