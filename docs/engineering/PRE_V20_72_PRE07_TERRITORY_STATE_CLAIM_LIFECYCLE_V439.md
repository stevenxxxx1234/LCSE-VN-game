# PRE-07 V439：TerritoryState 初始化与 Controller / Sovereign 宣称生命周期

## 1. 与 V438 的分工

V438 定义 Country/City TerritoryState 的版本化领域事实、验证器和纯 patch 规则；V439 将其中两类实际业务操作接入既有 GameCommand / DomainEvent / executeAuthoritativeMutation / WorldStore 写入路径：
- 在已建立 Country 治理章程的前提下，显式初始化指定 Country 或 City 的 TerritoryState；
- 由领地主张方提交 Claims，再由明确 Sovereign 的 Controller 裁定，主张方可依法撤回未最终裁定的记录。

V439 不把“根政府行政章程”偷换成“主权”，不允许 LegalOwner、Controller、Sovereign、Occupier 或 Claimant 相互代签。

## 2. 新增命令与权威服务

新增 services/territoryGovernanceOperationsService.ts，并在集中 GameCommandType / GAME_COMMAND_TYPES 中注册：
- territory.state.initialize
- territory.claim.submit
- territory.claim.review
- territory.claim.withdraw

所有写入使用稳定 requestId 派生命令幂等 ID，每次执行尝试保留独立 DomainEvent ID；事务由 executeAuthoritativeMutation 管理。WorldStore 更新使用现有 _internal_setCountries 路径，之后完整运行 TerritoryStateWorldGraph 校验并读取对应 Country/City 状态，执行精确 JSON readback。

### 2.1 TerritoryState 初始化

initializeTerritoryState：
- 目标必须是唯一 Country 或唯一 City；
- 必须具有 Country 根治理章程；
- charter governingFactionId 必须唯一直接登记在 Country 根 Factions 中并保持 government 类型；
- 只有该根 Government Faction 的当前稳定 Controller CharacterId 可以初始化 Country 或该 Country 下的 City；
- 初始化生成 revision=1 与一条来源 DomainEvent 绑定的 initialized Transition；
- legalOwnerFactionId、controllerFactionId、sovereignFactionId 均保持 undefined，occupation 为 none，claims 为空、supplyReach 为 unassessed；绝不从 Faction 地理位置、名称、A 层签发权、旧 leader、Owner/Controller 或地图颜色自动推断政治归属。

### 2.2 领地宣称提交

submitTerritoryClaim：
- claimantFactionId 必须是世界中唯一存在的 Faction；
- actor 必须是该 Faction 的唯一稳定 Controller，Owner、Leader 文本或其他角色不可替代；
- 每个 Claim 以稳定 claimId、claimantFactionId、asserted 状态、提出世界时刻、DomainEvent ID 和可选说明记录；
- 同一 Faction 在同一 Territory 不能同时创建多条 asserted/recognized/disputed 有效宣称；
- 新 claim 通过 applyTerritoryStatePatch 写入，生成 claim 类型 Transition；不改变 legal owner / controller / sovereignty / occupation / influence。

### 2.3 主权裁定

reviewTerritoryClaim：
- 只有 TerritoryState 中显式配置的 sovereignFactionId 所属 Faction 的 Controller 才能裁定；
- sovereignFactionId 未配置时拒绝裁定；不以 Country governance charter、法律所有者、实际控制者、占领者或影响力最高者自动替代主权机关；
- 可对 asserted claim 作 recognized / disputed / rejected 裁定；
- claim 保留最初 sourceEventId，并单独记录 reviewedByCharacterId、reviewedAtWorldHours、reviewSourceEventId；
- 裁定仅改变 claim 状态与 Transition，不自动把宣称者设为法理所有者/控制者/主权者。

### 2.4 宣称方撤回

withdrawTerritoryClaim：
- 只允许原 claimantFactionId 的唯一 Controller 操作；
- 仅 asserted 或 disputed 宣称可由提出方主动撤回；recognized/rejected 的最终裁定不得走自助撤回；
- 保留原始提出事件，并单独记录撤回 Actor、时间和 reviewSourceEventId。

## 3. 事务与验证

- 所有命令在 GameCommand 集中注册，未知命令不能执行。
- 稳定 requestId 派生 commandId，已提交请求重放返回既有结果。
- 角色 Actor 必须存在、身份唯一且 alive；FactionId 必须在当前完整世界图谱中唯一存在。
- 每次写入都使用当前世界版本，防止基于陈旧 TerritoryState 执行。
- WorldStore 写入前执行全体 Country/City TerritoryState 引用校验；写入后精确读取目标状态并比对请求结果。
- TerritoryState 的 transition revision、事件来源、发生时间与 facets 由 V438 规则负责验证；服务不直接拼接或绕过 revision。
- 命令失败由外层 executeAuthoritativeMutation 回滚；服务不捕获后伪造成功。

## 4. 测试与 CI

新增 tests/v439-territory-governance-operations.test.mjs、test:v439-territory-governance-operations 及独立 workflow 步骤。

覆盖：
- 注册四项命令；
- 根 Country Controller 初始化 Country 和 City；
- 非 Controller、其他 Faction Controller 未经授权不得初始化；
- 初始化幂等重放；
- 初始状态不自动生成法律所有者、控制者、主权者；
- Claimant Controller 可提出宣称，非 Controller 被拒绝；
- 同一 Faction 的有效重复宣称被拒绝；
- Country charter Government Controller 无权替代 Sovereign Controller 裁定；
- 显式 Sovereign Controller 可认定或争议宣称，并留下裁定来源事件；
- 裁定不会改变 LegalOwner / Controller / Sovereign；
- 原 Claimant Controller 可撤回 asserted/disputed 宣称；
- recognized 宣称不可再自助撤回；
- 缺失 Sovereign 时拒绝裁定；
- 每项状态修改均执行 TerritoryState world validator 和提交后 readback。

## 5. 未完成项与严格权限边界

V439 不实现以下尚未接入真实业务来源的事项：
- LegalOwner 变更 / 土地买卖 / 赠与 / 兼并合同；
- Controller 改变 / 军事控制 / 政权接管；
- Sovereign 变更 / 外交承认 / 政权更替；
- Occupation 开始、结束和撤军——必须等待正式战争/军事行动结果；
- TaxPolicy 实际扣款、地方财政收入、GovernanceCost 维护费账本；
- LocalGovernor 的完整任命/卸任、权限、任期与行政职责；
- FactionReach、SupplyReach、AdministrativeCapacity 的计算与真实供给/行政能力来源。

没有对应授权主体、真实领域证据和可回读结果时，不提供任意字段编辑入口；不以“通用 patch”允许操作者直接改写政治事实。

V439 不修改 A/B/C 准入、成员/职位/雇佣、双模式、NPC 身份、关系/好感、战斗、修行、物品或既有内容禁令，不改变 Character.Location，也不自动生成 NPC 或人口。

## 6. CI 状态

V439 服务、GameCommand 注册、独立测试、npm script、workflow path filter 和本报告已提交到 feature/pre-01-02-technique-progression。必须以最新 HEAD 对应的完整 GitHub Actions 成功为准，当前单元不得仅因本地/静态编写完成而标记为 CI_VERIFIED。PRE-07 与 V20.72.0 前预备工程整体仍未完成。
