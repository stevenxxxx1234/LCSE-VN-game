# PRE-07 V438：TerritoryState 独立领地事实模型与政治身份分离

## 1. 对照 V20.77 目标

《VN Simulator V20.72.0—V20.80.0 阶段详细内容扩展》V20.77 要求建立 TerritoryState、LegalOwnerFactionId、ControllerFactionId、SovereignFactionId、OccupationStatus、Claims、TaxPolicy、LocalGovernor、FactionReach、AdministrativeCapacity、SupplyReach、GovernanceCost、TerritoryTransition 和 TerritoryEvent，并明确法理所有权、实际控制、主权、占领、宣称、影响力不可混用。

V438 把这些概念建立为 Country/City 的可选、版本化、可验证的权威事实模型。V438 不推断旧档状态，不把 Country 治理章程等同于领地所有权、控制权或主权。

## 2. 领域模型

新增 domain/territoryStateRules.ts 与 domain/v438ModelExtensions.ts。

Country/City 增加可选 territorialState：
- schemaVersion、rulesetId、territoryId、territoryKind、revision；
- legalOwnerFactionId：法理所有者；
- controllerFactionId：当前实际控制者；
- sovereignFactionId：主权主体；
- occupation：未占领/被占领事实、占领方、时间与来源事件；
- claims：独立的领地宣称记录和生命周期；
- taxPolicy：税率 basis points、征收周期、征收机关、有效时间和来源事件；
- localGovernor：独立的地方官员 CharacterId、任命机关、任期和来源；
- factionReach：各 Faction 独立影响力评估记录；
- administrativeCapacityPoints：行政承载能力；
- supplyReach：补给覆盖率及评估证据；
- governanceCost：版本化日常治理维护成本估算；
- updatedAtWorldHours、updatedByCharacterId、sourceEventId；
- append-only transitions：变更类型、变更 facets、from/to revision、执行者、时间及来源事件。

这些字段彼此独立。法理所有者不自动成为控制者/主权者；占领不自动变更所有权；提出宣称不自动得到认可；影响力不等于控制；治理章程不自动赋予税收或领地所有权。

## 3. 集中规则和数据约束

TERRITORY_STATE_RULESET_V1 集中定义模型版本与安全上限：
- 领地变更历史、Claims、FactionReach 记录上限；
- AdministrativeCapacity、FactionReach 分数上限；
- TaxRate 最大 10,000 basis points；
- SupplyReach 覆盖率最大 10,000 basis points；
- GovernanceCost 非负安全整数。

集中 validator：
- 目标 Country/City ID 与 kind 必须完全匹配；
- LegalOwner、Controller、Sovereign、OccupyingFaction、Claimant、TaxCollector、Governor Appointer、Influence Faction 必须引用世界中真实 Faction；
- Governor 必须引用合法 CharacterId，可选 Character index 存在性校验；任期截止时间必须晚于任命时间；
- occupation=none 不允许残留占领方、占领时间或来源事件；occupied 必须有完整来源；
- ClaimId 唯一；同一 Faction 不得有多条同时有效的 asserted/recognized/disputed claim；claim 文本通过全局内容禁令；
- TaxPolicy 的税率和征收周期、LocalGovernor 任命来源、FactionReach 来源、SupplyReach 评估、GovernanceCost 估算均完整验证；
- Transition 必须有唯一稳定 ID、有效 type/facets、严格递增 revision、单调世界时间、有效 Actor 和来源事件；最后 transition 与状态 revision/updatedAt 一致；
- 变更 patch 必须只包含允许 facets；没有实际值变化的 no-op 不产生伪 Transition；
- 每次 patch 在返回新状态前完整验证新旧状态、世界 Faction 引用、事件时间及 transition history。

## 4. Legacy 与 A/B/C 不变式

- 旧版 Country/City 没有 territorialState 时继续可玩，validator 将其计为未建模状态；不根据 territorialGovernance、territorialAuthority、Faction 首项、地图颜色、Faction 所属地区或 Character.Location 自动生成 LegalOwner/Controller/Sovereign。
- V437 Country governance charter / V425 A-layer issuer policy 与 V438 TerritoryState 是不同领域事实：签发登记权限不自动等于法理所有权、实际控制或主权。
- Territory population、B 层普通组织成员 Member Cohort、C 层员工/职业合同、军事 Cohort 不在 V438 中混合计数；后续独立 PRE-07 工程再接入聚合人口与武装单位模型。
- V438 只创建领域模型/validator/变更纯规则，不直接收税、不扣资金、不任命 NPC、不改变 Character.Location、不改变成员/职位/雇佣。
- 地图颜色仍不得写入 TerritoryState；地图只能读取 TerritoryState 做投影。

## 5. 测试

新增 tests/v438-territory-state-separation.test.mjs，独立 test:v438-territory-state-separation 与 workflow 步骤。

覆盖：
- Country 和 City 两类初始化；
- 独立 LegalOwner、Controller、Sovereign、Occupation、Claim、TaxCollector、LocalGovernor、FactionReach；
- 行政容量、补给覆盖、治理成本；
- transition revision/facets/source provenance；
- world graph faction references 和 Country/City kind 校验；
- readback 快照脱离原存储引用；
- 旧存档没有 TerritoryState 时不自动迁移；
- no-op patch、未知 Faction 引用、非法 occupation、超限税率/供应覆盖、重复有效 claims、内容禁令、错误 revision sequence 均拒绝。

## 6. 尚未完成项

- V438 不执行土地交易、控制权转移、主权交接、战争占领/撤军、宣称裁定、税款征收或地方官员任免；这些必须通过各自授权主体、证据和领域事务。
- TaxPolicy 只是政策参数，不是 EconomyLedger 的真实扣款或财政收入；GovernanceCost 是估算，不扣资产；SupplyReach 是评估，不直接创建/消耗资源。
- 尚未接入战争/战斗结果到 Occupation、外交承认到 Sovereignty、合同/交易到 LegalOwner、地方治理任命和财税账本。
- 尚未建立 TerritoryTransition 与 DomainEventJournal 的全量跨版本回放/迁移验收；V438 的领域 transitions 已保留来源 ID，但完整生命周期服务仍需后续单元。
- 尚未完成 TerritoryState 的 FactionScreen/地图分层显示、可观测性/情报范围、人口/资源/市场联动。
- PRE-07 仍需继续推进军事 Cohort、普通成员 Cohort、地域 Population、领地治理后果、战争/占领、税务财政和旧存档全路径保护。
- V438 不代表 V20.77 或 PRE-07 完成，更不代表 V20.72.0 前所有预备工程完成。

## 7. CI 状态

代码、模型、领域测试、独立 npm 脚本、workflow path filters 和 V438 独立 CI 步骤已提交到 feature/pre-01-02-technique-progression。只有最新 HEAD 对应的完整 GitHub Actions 通过后才标记为 CI_VERIFIED；当前先前失败的旧 CI 日志不代表最新 HEAD 的结果。
